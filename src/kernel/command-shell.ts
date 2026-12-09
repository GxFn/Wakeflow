import type { WakeflowDurableId } from "../contracts/identity/wakeflow-durable-id.js";
import type { WakeflowWindowRole } from "../contracts/vocabulary/wakeflow-role-tool-access.js";
import { computeCanonicalJsonSha256Digest } from "../foundation/crypto/canonical-json-sha256.js";
import type { Sha256Digest } from "../foundation/crypto/sha256.js";
import { type JsonValue, parseJsonValue } from "../foundation/data/json-value.js";
import {
  RootedDirectory,
  type RootedDirectoryDurability,
  RootedDirectoryError,
  type RootedDirectoryErrorReason,
  type RootedDirectoryOpenErrorReason,
  type RootedDirectoryOpenOptions,
} from "../foundation/filesystem/rooted-directory.js";
import type { UuidV4Factory } from "../foundation/identity/uuid-v4.js";
import { currentUserHomeDirectory } from "../foundation/node/user-home-directory.js";
import type { UtcWallClock } from "../foundation/time/wall-clock.js";
import { fail, toWakeflowError } from "./error.js";
import type { WakeflowArtifactWriterStamp } from "./wakeflow-artifact-identity.js";
import { withWorkspaceOperationScope } from "./workspace-operation-scope.js";
import { assertWithinByteLimit } from "./limits.js";
import { parsePublicRequestJson } from "./public-request.js";
import {
  assertPublicJson,
  assertRequestFreeOfPrivateText,
  createRedactionBoundary,
  type RedactionBoundary,
} from "./redaction.js";

/**
 * Wakeflow Kernel / Command Shell：三种公共调用形状共用的外壳。
 *
 * 一次调用固定经过：请求解析、字节上限、去掉 `root` 的请求摘要与隐私扫描、
 * 打开工作区根、建立脱敏边界、由切片打开上下文、执行形状特有的主体、
 * 对结果做脱敏与上限检查、关闭上下文与根。追加形状与效果形状各自只提供主体。
 *
 * 公共 MCP 请求在这里第一次被准入（R13）：SDK 的校验器放行、入口不再解析，这里唯一一次被动 JSON
 * 解析失败即 `invalid-request/not-json`；随后切片的 `parseRequest` 拿这份 JSON 跑唯一一次请求 Schema。
 */

export interface CommandShellSpec<Envelope extends { readonly root: string }, Input, Context> {
  readonly tool: string;
  /**
   * 这次调用的工作区范围，只凭准入过的请求判断（不看根）：`read` 不写，其余都是变更。Maintenance owns its
   * gate; all other mutations enter before loading their context.
   */
  readonly scope: (
    request: Readonly<Pick<CommandShellBinding<Envelope, Input>, "envelope" | "input">>,
  ) => "read" | "shared" | "exclusive" | "maintenance";
  /**
   * 用切片自己的 Schema 解析请求；返回信封与切片输入。拿到的是外壳已经被动解析过的 JSON，
   * 切片不必再解析一遍。
   */
  readonly parseRequest: (
    value: JsonValue,
  ) => Readonly<{ readonly envelope: Envelope; readonly input: Input }>;
  /** 打开本次命令需要的上下文（配置、权威、Demand 根、宿主 facade 等）。 */
  readonly open: (workspaceRoot: RootedDirectory, envelope: Readonly<Envelope>) => Promise<Context>;
  readonly close: (context: Context) => Promise<void>;
  /** 除工作区根与 home 之外还必须脱敏的值，例如 ledger 根与宿主句柄。 */
  readonly privateValues?: (context: Context) => Iterable<string>;
  /**
   * 请求隐私扫描跳过的顶层字段路径（点分，相对请求对象），例如 `observation.worktree`：
   * 只给"内核准入要求原文、且只进私有回执、从不回到公共结果"的字段（§13.128）。结果侧的
   * 公共边界不受影响，仍然逐值脱敏。
   */
  readonly requestPrivacyExemptPaths?: readonly string[];
}

/**
 * 一次调用的注入执行选项，三种调用形状与每个工具共用一份（主题 C 批 R）。
 *
 * 这些值只能由进程内的调用方注入，永远不来自请求、信封或任何线格式；公共请求里没有、也不会有
 * `durability` 字段。组合根每次调用给的是取消信号、本进程的写者戳与过期制品守卫，其余只有测试注入：生产
 * 不传 `durability`，因此工作区根始终是 `fsync`，工作区下派生出的根也一路继承同一档。外壳自己只读
 * `durability`、`signal` 与 `beforeMutation`；其余原样留给切片。
 */
export interface CommandExecution {
  readonly signal?: AbortSignal;
  /** 工作区根这次打开的持久化级别；只有一次性测试工作区才会传 `none`。 */
  readonly durability?: RootedDirectoryDurability;
  readonly clock?: UtcWallClock;
  /** 测试接缝：固定新生成的标识；生产不传。 */
  readonly uuidFactory?: UuidV4Factory;
  /** 本进程的写者戳（C11），盖在这次调用的持久写入上；省略或 null 即不盖戳（测试构建没有 manifest）。 */
  readonly writer?: Readonly<WakeflowArtifactWriterStamp> | null;
  /**
   * 过期制品守卫（裁定 X1）：请求准入之后、打开根之前，范围不是 `read` 时调用一次；它的拒绝是
   * `WakeflowError`，原样上抛。
   */
  readonly beforeMutation?: () => void;
  /**
   * 调用这次工具的窗口（1.4.10 设计 4.5）：服务进程认出的自己所属的窗口；认不出（还没有记录、父进程不在、会话
   * 没有绑定、宿主认不出线程、窗口或它的 pod 已不在配置里）为 null 或省略。用于窗口判断的"Controller 看的是自己
   * 的窗口"、用量记录的角色，以及 Controller 缺省落在自己的 pod：建 Demand 不带 `podId` 时取它的 pod，快速 Demand
   * 在它的 pod 里计划，status 的头先取它的 pod 能走的一步。调用者本身不写进 Demand 的提交、证据或决定，提交里只有
   * 它选出的 `podId`。它不是准入的条件：拒绝只来自它选出的 pod 自己的状态（在关闭、忙、缺回执），与显式传那个
   * `podId` 时同一个原因。
   */
  readonly caller?: Readonly<WakeflowCallerWindow> | null;
}

/** 认出的调用窗口：窗口、它的角色、它所在的 pod 与那个 pod 的位置（主 pod 或工作树 pod）。 */
export interface WakeflowCallerWindow {
  readonly windowId: string;
  readonly role: WakeflowWindowRole;
  readonly podId: WakeflowDurableId<"pod">;
  readonly podPlacement: "primary" | "worktree";
}

function rootOpenOptions(
  options: Readonly<CommandExecution>,
): Readonly<RootedDirectoryOpenOptions> | undefined {
  return options.durability === undefined ? undefined : { durability: options.durability };
}

/**
 * 打开工作区根失败的公开回答，逐个写成字面量（拒绝参考只看得见字面量，批 6a）；表按
 * `RootedDirectoryOpenErrorReason` 穷尽，`open` 多一个分类编译器就要这里表态。路径本身不对（不在、是符号
 * 链接、不是目录、不是规范路径、打开时被换了）是 `root-invalid`，分类原样作为原因；路径没错、目录却打不开
 * 或查不了（`EACCES` 一类，`causeCode` 说是哪个），或平台没有安全的目录打开，是 `io-failure/root-open`：
 * 换一个路径不解决它（L24）。
 */
const ROOT_OPEN_REFUSALS: {
  readonly [Reason in RootedDirectoryOpenErrorReason]:
    | readonly ["root-invalid", Reason]
    | readonly ["io-failure", "root-open"];
} = Object.freeze({
  "root-input": ["root-invalid", "root-input"],
  "unsupported-platform": ["io-failure", "root-open"],
  "root-not-found": ["root-invalid", "root-not-found"],
  "root-symlink": ["root-invalid", "root-symlink"],
  "root-type": ["root-invalid", "root-type"],
  "root-alias": ["root-invalid", "root-alias"],
  "root-open-failure": ["io-failure", "root-open"],
  "root-changed": ["root-invalid", "root-changed"],
  "inspection-failure": ["io-failure", "root-open"],
});

function isRootOpenErrorReason(
  reason: RootedDirectoryErrorReason,
): reason is RootedDirectoryOpenErrorReason {
  return Object.hasOwn(ROOT_OPEN_REFUSALS, reason);
}

export interface CommandShellBinding<Envelope, Input> {
  readonly envelope: Readonly<Envelope>;
  readonly input: Input;
  /** 请求去掉 `root` 后的 JSON；根路径本来就是私有值，且随机器不同。 */
  readonly payload: JsonValue;
  readonly requestDigest: Sha256Digest;
  readonly workspaceRoot: RootedDirectory;
}

function payloadWithoutRoot(json: JsonValue): JsonValue {
  if (json === null || typeof json !== "object" || Array.isArray(json)) {
    fail("invalid-request", "not-object", "$request");
  }
  return Object.freeze(Object.fromEntries(Object.entries(json).filter(([key]) => key !== "root")));
}

/**
 * 执行一个公共命令：`admit` 在打开上下文之前做形状特有的纯校验，`body` 在上下文里
 * 执行并返回组装好的公共结果。任何异常都收敛为 `WakeflowError`。
 *
 * "这次调用会不会写"只在这里判断一次（裁定 X1）：请求准入之后，`scope` 不是 `read` 就先过
 * `execution.beforeMutation`，然后才打开工作区根。
 */
export async function runCommandShell<
  Envelope extends { readonly root: string },
  Input,
  Context,
  Result,
>(
  spec: Readonly<CommandShellSpec<Envelope, Input, Context>>,
  value: unknown,
  admit: (binding: Readonly<CommandShellBinding<Envelope, Input>>) => void,
  body: (
    context: Context,
    binding: Readonly<CommandShellBinding<Envelope, Input>>,
    boundary: Readonly<RedactionBoundary>,
  ) => Promise<Result>,
  execution: Readonly<CommandExecution> = {},
): Promise<Result> {
  const json = parsePublicRequestJson(value);
  assertWithinByteLimit(json, "publicRequestBytes", "$request");
  const { envelope, input } = spec.parseRequest(json);
  const payload = payloadWithoutRoot(json);
  const requestDigest = computeCanonicalJsonSha256Digest(payload);
  const mode = spec.scope({ envelope, input });
  if (mode !== "read") execution.beforeMutation?.();

  let workspaceRoot: RootedDirectory;
  try {
    workspaceRoot = await RootedDirectory.open(
      envelope.root,
      "$request.root",
      rootOpenOptions(execution),
    );
  } catch (error: unknown) {
    if (error instanceof RootedDirectoryError && isRootOpenErrorReason(error.reason)) {
      const [code, reason] = ROOT_OPEN_REFUSALS[error.reason];
      fail(code, reason, "$request.root", { cause: error });
    }
    throw error;
  }
  const binding: Readonly<CommandShellBinding<Envelope, Input>> = Object.freeze({
    envelope,
    input,
    payload,
    requestDigest,
    workspaceRoot,
  });
  let boundary = createRedactionBoundary([
    envelope.root,
    workspaceRoot.absolutePath,
    currentUserHomeDirectory(),
  ]);
  let context: Context | undefined;
  let result: Result | undefined;
  let failure: unknown;
  try {
    admit(binding);
    assertRequestFreeOfPrivateText(
      withoutExemptPaths(payload, spec.requestPrivacyExemptPaths ?? []),
      boundary,
      "$request",
    );
    const execute = async () => {
      let bodyFailure: unknown;
      try {
        context = await spec.open(workspaceRoot, envelope);
        if (spec.privateValues !== undefined) {
          boundary = createRedactionBoundary([
            ...boundary.privateValues,
            ...spec.privateValues(context),
          ]);
        }
        const assembled = await body(context, binding, boundary);
        // 这道结果检查只有外壳做得了：边界里的工作区实路径、ledger 根与宿主句柄只在上下文里；快速
        // Demand 与续接一步的内部调用、测试里直接调用的工具也都不经 MCP 入口。入口那道进程边界
        // 另管不经外壳的组合结果，两道互不替代。`Result` 是切片的类型，扫描与度量要 JSON 值，所以先解析。
        const assembledJson = parseJsonValue(assembled, "$result");
        assertPublicJson(assembledJson, boundary, "$result");
        assertWithinByteLimit(assembledJson, "publicResultBytes", "$result");
        result = assembled;
      } catch (error: unknown) {
        bodyFailure = error;
      }
      const opened = context;
      context = undefined;
      if (opened !== undefined) {
        try {
          await spec.close(opened);
        } catch (error: unknown) {
          bodyFailure ??= error;
        }
      }
      if (bodyFailure !== undefined) throw bodyFailure;
    };
    if (mode === "read" || mode === "maintenance") await execute();
    else
      await withWorkspaceOperationScope(
        workspaceRoot,
        mode,
        execute,
        execution.signal === undefined ? {} : { signal: execution.signal },
      );
  } catch (error: unknown) {
    failure = toWakeflowError(error, "$request");
  }
  failure = await releaseCommandShell(spec, context, workspaceRoot, failure);
  if (failure !== undefined) throw failure;
  if (result === undefined) fail("unexpected", "no-result", "$result");
  return result;
}

/** 去掉请求里豁免扫描的字段（只走对象路径；路径不存在即原样；从不原地修改输入）。 */
function withoutExemptPaths(payload: JsonValue, paths: readonly string[]): JsonValue {
  let current = payload;
  for (const dotted of paths) current = withoutPath(current, dotted.split("."));
  return current;
}

function withoutPath(value: JsonValue, segments: readonly string[]): JsonValue {
  const [head, ...rest] = segments;
  if (head === undefined || typeof value !== "object" || value === null || Array.isArray(value)) {
    return value;
  }
  if (!Object.hasOwn(value, head)) return value;
  const copy: Record<string, JsonValue> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (key !== head) {
      copy[key] = entry;
    } else if (rest.length > 0) {
      copy[key] = withoutPath(entry, rest);
    }
  }
  return copy;
}

/** 关闭上下文与根；主体失败优先，关闭失败只在主体成功时成为结局。 */
async function releaseCommandShell<Envelope extends { readonly root: string }, Input, Context>(
  spec: Readonly<CommandShellSpec<Envelope, Input, Context>>,
  context: Context | undefined,
  workspaceRoot: RootedDirectory,
  failure: unknown,
): Promise<unknown> {
  let outcome = failure;
  if (context !== undefined) {
    try {
      await spec.close(context);
    } catch (error: unknown) {
      outcome ??= toWakeflowError(error, "$context");
    }
  }
  try {
    await workspaceRoot.close();
  } catch (error: unknown) {
    outcome ??= toWakeflowError(error, "$request.root");
  }
  return outcome;
}
