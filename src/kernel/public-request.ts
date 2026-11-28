import { type JsonValue, JsonValueError, parseJsonValue } from "../foundation/data/json-value.js";
import { fail } from "./error.js";

/**
 * Wakeflow Kernel / Public Request：公共请求唯一的被动 JSON 解析（R13）。
 *
 * 失败即 `invalid-request/not-json`，路径指到第一个不是 JSON 的成员。命令外壳对每个请求调用它一次；不经外壳的
 * 入口（快速 Demand 工具的运行）与按引用读回观察文件、拼成新请求再准入的切片（投递结局）调用同一个函数。切片合同
 * 的请求解析只接 `JsonValue`，从不再解析一遍。它不是外壳：切片可以直接引用它，外壳本身只经 `application/command`
 * 到达（依赖规则 `capabilities-use-application-tool-shells`）。
 */
export function parsePublicRequestJson(value: unknown): JsonValue {
  try {
    return parseJsonValue(value, "$request");
  } catch (error: unknown) {
    if (error instanceof JsonValueError) {
      fail("invalid-request", "not-json", error.path, { cause: error });
    }
    throw error;
  }
}
