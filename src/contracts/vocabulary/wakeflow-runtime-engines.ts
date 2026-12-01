/**
 * Wakeflow Contracts / Vocabulary：运行时 Node 引擎范围（open-items A6，§13.167）。
 *
 * 运行时这一侧的声明：Claude 助手脚本在构建时把范围与边界填进 preflight，按它核对当前 node。tooling
 * 有自己的编译根，不能 import 本文件，所以两个插件 `package.json` 的 `engines.node` 与两个 launcher
 * 顶部的守卫读 tooling 的 `PLUGIN_ENGINES_NODE`，根 `package.json` 再声明一次；制品测试核对三处逐字
 * 相同。`Error.isError` 这类较新的入口在更早的 Node 上会在错误处理路径深处才失败，所以守卫必须在任何
 * 业务代码之前跑。
 *
 * 范围是几段 `>=A.B.C <D` 用 ` || ` 连起来，25 不在内。26 那一段是开发与门所在的版本，下界是整门实际
 * 跑过的版本。24 那一段只为 Codex 桌面应用留着：它用自带的 Node 启动 MCP 与 hook，那个 Node 由应用管理、
 * 配置改不了，所以下界取它今天带的 24.22.3（1.4.7，open-items E6；1.4.6 的下界是 24.19.0）。应用自己带
 * 26 之后这一段去掉，范围回到一段。
 */
export const WAKEFLOW_NODE_ENGINES = ">=24.22.3 <25 || >=26.13.1 <27" as const;

/** 范围里的一段：最低版本与不含的主版本上限。 */
export interface WakeflowNodeEngineBounds {
  readonly minimum: readonly [number, number, number];
  /** 不含的上界主版本号。 */
  readonly exclusiveMajor: number;
}

const ENGINES_PART_PATTERN = /^>=(\d+)\.(\d+)\.(\d+) <(\d+)$/u;

/** 解析 `>=A.B.C <D || >=E.F.G <H` 形的范围，每段一项，按书写顺序；任何一段形状不对即 TypeError。 */
export function parseWakeflowNodeEngineBounds(
  range: string = WAKEFLOW_NODE_ENGINES,
): readonly Readonly<WakeflowNodeEngineBounds>[] {
  return Object.freeze(
    range.split(" || ").map((part) => {
      const match = ENGINES_PART_PATTERN.exec(part);
      if (match === null) {
        throw new TypeError("Wakeflow node engines must look like >=A.B.C <D, joined by ' || '.");
      }
      return Object.freeze({
        minimum: Object.freeze([Number(match[1]), Number(match[2]), Number(match[3])]) as readonly [
          number,
          number,
          number,
        ],
        exclusiveMajor: Number(match[4]),
      });
    }),
  );
}
