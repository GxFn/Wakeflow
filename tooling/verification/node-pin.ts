import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Wakeflow Tooling / Node pin（open-items D14，gate-log §13.320）。
 *
 * `.nvmrc` 是开发用 Node 版本唯一写下的地方：远端的作业读它（`node-version-file`），本机的整门在
 * 启动时拿正在运行的 Node 与它比对。起因是一次真实的失败：1.4.5 的整门在比钉住的版本新的 24.x 上是
 * 绿的，远端在同一个提交上 7 条不过（`fs.cp` 对目录权限位的处理在两个小版本上不同）。
 *
 * 整门（`wf verify gate`、`gate:sandbox`）在别的版本上拒绝启动，除非显式设了
 * `WAKEFLOW_ALLOW_UNPINNED_NODE=1`（有意在别的版本上跑的一遍，例如在新的大版本上的试验）；其余档位
 * 只在摘要里报告。交接清单的 `node-pin` 一项不看这个开关：版本不同就是失败。没有 `.nvmrc` 的目录
 * （夹具）不比对。`tooling/sandbox-gate.mjs` 是不经编译的脚本，
 * 自己实现同一条规则与同一个开关。
 */

export const NODE_PIN_FILE = ".nvmrc";
export const ALLOW_UNPINNED_NODE_VARIABLE = "WAKEFLOW_ALLOW_UNPINNED_NODE";

export interface NodePin {
  readonly running: string;
  /** `.nvmrc` 写的版本（去掉前导 `v`）；文件不在时为 null。 */
  readonly pinned: string | null;
  /** 没有钉住的版本可比时为 null。 */
  readonly matches: boolean | null;
}

export function inspectNodePin(root: string): Readonly<NodePin> {
  const running = process.versions.node;
  let pinned: string | null;
  try {
    pinned = readFileSync(path.join(root, NODE_PIN_FILE), "utf8").trim().replace(/^v/u, "");
  } catch {
    pinned = null;
  }
  return Object.freeze({ running, pinned, matches: pinned === null ? null : pinned === running });
}

export class NodePinError extends Error {
  readonly code = "node-not-pinned-version";
  constructor(pin: Readonly<NodePin>) {
    super(
      `the full gate runs on the Node that ${NODE_PIN_FILE} pins (${pin.pinned}); this is ${pin.running}. ` +
        `Switch to ${pin.pinned}, or set ${ALLOW_UNPINNED_NODE_VARIABLE}=1 for a deliberate run on another version.`,
    );
  }
}

/** 整门的入口检查：版本不同且没有显式开关就抛出；放行时返回比对结果，由调用方写进摘要。 */
export function requirePinnedNode(
  root: string,
  env: NodeJS.ProcessEnv = process.env,
): Readonly<NodePin> {
  const pin = inspectNodePin(root);
  if (pin.matches === false && env[ALLOW_UNPINNED_NODE_VARIABLE] !== "1")
    throw new NodePinError(pin);
  return pin;
}
