import os from "node:os";
import {
  type CallToolResult,
  fromJsonSchema,
  type JsonSchemaType,
  type JsonSchemaValidator,
  type jsonSchemaValidator,
  type McpServer,
} from "@modelcontextprotocol/server";

import type { WakeflowTool } from "../application/command/tool-definition.js";
import type { WakeflowToolName } from "../contracts/vocabulary/wakeflow-tool-names.js";
import { canonicalizeJson } from "../foundation/data/canonical-json.js";
import { type JsonValue, parseJsonValue } from "../foundation/data/json-value.js";
import { RootedDirectory } from "../foundation/filesystem/rooted-directory.js";
import { readMonotonicClock } from "../foundation/time/monotonic-clock.js";
import { monotonicDurationBetween } from "../foundation/time/monotonic-duration.js";
import type { WakeflowCallerWindow } from "../kernel/command-shell.js";
import { toWakeflowError, type WakeflowError } from "../kernel/error.js";
import { createIncidentId, recordIncident } from "../kernel/incident.js";
import { assertCanonicalTextWithinLimit } from "../kernel/limits.js";
import { assertPublicJson, createRedactionBoundary } from "../kernel/redaction.js";
import { publicToolDefinition } from "../kernel/tool-registry.js";
import type { WakeflowHostRuntime } from "../workspace/host/wakeflow-host.js";
import type { WakeflowNarrowedWindowRole } from "../contracts/vocabulary/wakeflow-role-tool-access.js";
import { wakeflowArtifactWriterOf } from "./wakeflow-artifact-identity.js";
import type { WakeflowCallAuthorizer } from "./wakeflow-caller-role-gate.js";
import type { WakeflowCallerWindowResolver } from "./wakeflow-caller-window.js";
import { createToolUsageRecorder, type ToolUsageOutcome } from "./wakeflow-tool-usage-record.js";

/**
 * Wakeflow Entrypoint / MCP：公共工具的协议边界。
 *
 * 官方 SDK 拥有协议与工具调用生命周期；这里只做三件事：把每个登记好的工具注册一次、把它的结果投影为
 * canonical JSON 并做脱敏与上限检查、把错误收敛为稳定的错误信封。请求准入不在这里也不在 SDK 里：SDK 原样
 * 交出参数，命令外壳做被动 JSON 解析，工具合同跑唯一一次请求 Schema，失败是结构化的 `invalid-request`
 * （R13，2026-11-27 裁定）。"这次调用会不会写"也不在这里判断：过期制品守卫随执行选项交给外壳，外壳在请求
 * 准入之后按工具的范围决定是否调用它（裁定 X1）。
 *
 * 结果或错误信封建好之后，每次调用往工作区的私有目录追加一行本机用量记录（ADR-0034，
 * `wakeflow-tool-usage-record.ts`）：只有这里恰好看见每一次公共调用一次——命令外壳还会跑快速 Demand 与续接
 * 一步的内层调用，又看不见被角色门拒绝的调用。记录写成与否都不改变返回的结果。
 */

/** 进程级脱敏边界：用户 home 路径永不进入任何公共结果，与各 owner 的根扫描叠加。 */
const PROCESS_REDACTION_BOUNDARY = createRedactionBoundary([os.homedir()]);

/** 可安全公开到MCP错误信封中的稳定、脱敏领域错误字段。 */
interface WakeflowPublicMcpErrorDetails {
  readonly code: string;
  readonly reason: string;
  readonly path?: string;
  readonly retryable?: boolean;
  readonly details?: Readonly<Record<string, string>>;
  readonly causeCode?: string;
  readonly causeReason?: string;
}

interface WakeflowPublicMcpErrorEnvelope {
  readonly kind: "WakeflowMcpError";
  readonly schemaVersion: 1;
  readonly tool: string;
  readonly status: "error";
  readonly error: Readonly<WakeflowPublicMcpErrorDetails>;
}

/** 信封本身越过脱敏边界时退回的固定细节：封闭码里的 `unexpected`，原因只说明被脱敏。 */
const REDACTED_ERROR_DETAILS: Readonly<WakeflowPublicMcpErrorDetails> = Object.freeze({
  code: "unexpected",
  reason: "redacted",
  path: "$",
  retryable: false,
});

function errorEnvelope(
  tool: string,
  details: Readonly<WakeflowPublicMcpErrorDetails>,
): Readonly<WakeflowPublicMcpErrorEnvelope> {
  return Object.freeze({
    kind: "WakeflowMcpError",
    schemaVersion: 1,
    tool,
    status: "error",
    error: details,
  });
}

/**
 * 错误信封与成功结果过同一进程脱敏边界；越界时退回固定的 redacted 信封。每个错误先经内核收敛：
 * 内核错误原样投影，旧错误类按 `LEGACY_ERROR_CODE_FAMILIES` 翻成封闭码（§13.166 批次 1，旧的逐字段
 * 投影已退役），其余是 `unexpected`。
 */
function redactedErrorEnvelope(
  tool: string,
  details: Readonly<WakeflowPublicMcpErrorDetails>,
): Readonly<WakeflowPublicMcpErrorEnvelope> {
  const envelope = errorEnvelope(tool, details);
  try {
    assertPublicJson(
      parseJsonValue(envelope, "$mcpError"),
      PROCESS_REDACTION_BOUNDARY,
      "$mcpError",
    );
    return envelope;
  } catch {
    return errorEnvelope(tool, REDACTED_ERROR_DETAILS);
  }
}

/** 这两类失败对 Agent 没有可修的原因（G4），所以留事故记录并在信封里回显事故 id（G1）。 */
const INCIDENT_CODES: ReadonlySet<string> = new Set(["unexpected", "io-failure"]);

function requestRoot(request: unknown): string | null {
  if (typeof request !== "object" || request === null) return null;
  const root = (request as { readonly root?: unknown }).root;
  return typeof root === "string" ? root : null;
}

/** 尽力而为：请求指向一个已初始化的工作区才写；打开失败、不是工作区或写失败都静默。 */
async function recordToolIncident(
  request: unknown,
  tool: string,
  incidentId: string,
  failure: WakeflowError,
): Promise<void> {
  const root = requestRoot(request);
  if (root === null) return;
  let directory: RootedDirectory | null = null;
  try {
    directory = await RootedDirectory.open(root, "$request.root");
    await recordIncident(directory, {
      incidentId,
      source: "mcp-tool",
      tool,
      error: failure,
      requestKeys: Object.keys(request as object),
    });
  } catch {
    // 事故记录从不让失败的调用失败得更厉害。
  } finally {
    if (directory !== null) {
      try {
        await directory.close();
      } catch {
        // 根句柄关闭失败不改变结果。
      }
    }
  }
}

function writeIncidentLine(line: string): void {
  try {
    process.stderr.write(`${line}\n`);
  } catch {
    // stderr 不可用时结果不变。
  }
}

/** 一次失败的调用：交给 SDK 的结果，加信封里实际写出的 `code` 与 `reason`（用量记录记的就是这两个）。 */
interface FailedToolCall {
  readonly result: CallToolResult;
  readonly code: string;
  readonly reason: string;
}

async function failedToolResult(
  tool: string,
  error: unknown,
  request: unknown,
): Promise<Readonly<FailedToolCall>> {
  const failure = toWakeflowError(error, "$");
  let details: Readonly<WakeflowPublicMcpErrorDetails> = failure.toPublicDetails();
  if (INCIDENT_CODES.has(failure.code)) {
    const incidentId = createIncidentId();
    details = Object.freeze({
      ...details,
      details: Object.freeze({ ...(details.details ?? {}), incidentId }),
    });
    await recordToolIncident(request, tool, incidentId, failure);
    writeIncidentLine(
      `wakeflow: incident ${incidentId} (${tool}: ${failure.code}/${failure.reason})`,
    );
  }
  const envelope = redactedErrorEnvelope(tool, details);
  return {
    result: {
      content: [{ type: "text", text: canonicalizeJson(envelope, "$mcpError") }],
      isError: true,
    },
    code: envelope.error.code,
    reason: envelope.error.reason,
  };
}

/**
 * 把领域层的无原型JSON快照转换为MCP SDK可移植的标准JSON对象。
 * 文本与structuredContent共享同一Canonical JSON事实，避免两份独立投影漂移；进程脱敏扫的也是这份
 * 事实（规范化本身已经完成 JSON 准入，不再另走一遍）。命令外壳已按工作区边界检查过自己的结果，这里
 * 仍要再查：快速 Demand 与续接一步的组合结果从不整体经过外壳（续接的组合可以超过单个结果的上限），
 * 而这道进程边界与上限是每个工具共同的最后一道。
 */
function successfulToolResult(value: unknown): CallToolResult {
  const text = canonicalizeJson(value, "$result");
  assertCanonicalTextWithinLimit(text, "publicResultBytes", "$result");
  const structuredContent: JsonValue = JSON.parse(text);
  assertPublicJson(structuredContent, PROCESS_REDACTION_BOUNDARY, "$result");
  if (
    structuredContent === null ||
    Array.isArray(structuredContent) ||
    typeof structuredContent !== "object"
  ) {
    throw new TypeError("Wakeflow MCP structured result must be an object.");
  }
  return {
    content: [{ type: "text", text }],
    structuredContent: structuredContent as Record<string, unknown>,
  };
}

/**
 * 给 SDK 的请求校验器提供者：一律放行，参数原样交给工具回调（`fromJsonSchema` 的第二个参数就是 SDK 留给
 * 自定义校验的位置）。SDK 校验失败只会回一行纯文本工具错误（"Input validation error: …"），切片合同的
 * 结构化拒绝（`invalid-request`，`path` 与 `details.schema`，判别联合报选中的那一支，W39）就永远到不了
 * Agent；所以请求只在 Wakeflow 自己那里准入一次（R13）。`tools/list` 不经校验器：SDK 从同一份 Schema 的
 * `jsonSchema.input()` 生成目录，字节不变。
 */
const WAKEFLOW_PASS_THROUGH_VALIDATOR: jsonSchemaValidator = Object.freeze({
  getValidator<T>(_schema: JsonSchemaType): JsonSchemaValidator<T> {
    return (input: unknown) => ({ valid: true, data: input as T, errorMessage: undefined });
  },
});

/**
 * 向一个官方 MCP Server 注册给定的公共工具，每个一次，次序即 `tools/list` 的次序。
 *
 * `tools/list` 只公开请求 Schema（ADR-0004）；结果由各工具按结果 Schema 准入。每次调用先过角色门，再以
 * 组合根固定的宿主运行时与执行选项跑工具：取消信号、本进程的写者戳（C11，没有 manifest 的构建为 null）与
 * 过期制品守卫（没有制品身份时不给）。本函数不保存动态 registry、不选择领域 owner，也不解释业务错误。
 * `listedTools` 给了就只登记这些名字的工具（按角色的工具子集，ADR-0029），null 登记全部。`callerRole` 是进程
 * 启动时认出的窗口角色，只写进用量记录（Controller 与认不出的进程为 null）。`callerWindows` 认出这个服务进程属于
 * 哪个窗口（1.4.10）：认出的窗口随执行选项交给切片，用量记录的角色以它为准，并带上 pod 的位置。
 */
export function registerWakeflowPublicMcpCatalog(
  server: McpServer,
  tools: readonly WakeflowTool[],
  runtime: Readonly<WakeflowHostRuntime>,
  options: Readonly<{
    authorizeCall?: WakeflowCallAuthorizer;
    listedTools: readonly WakeflowToolName[] | null;
    callerRole?: WakeflowNarrowedWindowRole | null;
    callerWindows?: WakeflowCallerWindowResolver | null;
  }>,
): void {
  const { authorizeCall, listedTools } = options;
  const callerWindows = options.callerWindows ?? null;
  const writer = runtime.artifact === null ? null : wakeflowArtifactWriterOf(runtime.artifact);
  const guard = runtime.artifact?.assertUnchanged;
  const usage = createToolUsageRecorder(runtime.current.hostId, {
    role: options.callerRole ?? null,
    version: runtime.artifact?.version ?? null,
  });
  for (const tool of tools) {
    if (listedTools !== null && !listedTools.includes(tool.name)) continue;
    const definition = publicToolDefinition(tool);
    server.registerTool(
      definition.name,
      {
        title: definition.title,
        description: definition.description,
        inputSchema: fromJsonSchema<unknown>(
          definition.inputSchema as JsonSchemaType,
          WAKEFLOW_PASS_THROUGH_VALIDATOR,
        ),
        annotations: definition.annotations,
      },
      async (request: unknown, context) => {
        const signal = context.mcpReq.signal;
        const started = readMonotonicClock();
        let result: CallToolResult;
        let outcome: ToolUsageOutcome;
        let caller: Readonly<WakeflowCallerWindow> | null = null;
        try {
          // 按窗口角色的归属表（ADR-0020 决定 3）：认得出调用方角色而工具不归它时，在任何读写之前拒绝。
          await authorizeCall?.(tool.name, request, signal);
          // 这个服务进程属于哪个窗口（1.4.10）：交给切片作窗口判断的旁证、Controller 缺省的 pod 与用量记录的角色；
          // 认不出不是拒绝的理由。
          caller = (await callerWindows?.resolve(requestRoot(request))) ?? null;
          result = successfulToolResult(
            await tool.run(
              runtime,
              request,
              Object.freeze({
                signal,
                writer,
                ...(guard === undefined ? {} : { beforeMutation: guard }),
                ...(caller === null ? {} : { caller }),
              }),
            ),
          );
          outcome = { ok: true, result: result.structuredContent };
        } catch (error: unknown) {
          const failed = await failedToolResult(tool.name, error, request);
          result = failed.result;
          outcome = { ok: false, code: failed.code, reason: failed.reason };
        }
        // 结果已经建好：记录不用这次调用的取消信号（被取消的调用照样记下），写成与否都原样返回结果。
        await usage.record(requestRoot(request), {
          tool: tool.name,
          request,
          outcome,
          milliseconds: Number(monotonicDurationBetween(started, readMonotonicClock())) / 1_000_000,
          caller,
        });
        return result;
      },
    );
  }
}
