import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { isRecord } from "../verification/files.js";
import { npmCommand } from "../verification/process.js";

/**
 * Wakeflow Tooling / Handoff：`npm audit` 的读取端（1.4.6 技术升级计划第 4 项）。
 *
 * 1.4.6 开头的清点里 `npm audit` 报了 6 项而没有任何一步会去读它。这里只读，读两次：`npm audit --json`
 * 是整棵依赖树，`npm audit --json --omit=dev` 是去掉开发依赖之后的那一部分。后者覆盖随制品发出的包：
 * 制品的依赖闭包从编译产物实际 import 的包出发、沿锁文件展开，锁里标为 `dev` 的包进不了闭包
 * （`tooling/artifacts/plugin-dependency-closure.ts`），所以发出去的包都在非开发的那棵树里。交接清单
 * 据此分两类：发出去的包有通告是失败，只在开发依赖里的列出来供查看。没有锁文件、注册表够不着、
 * 超时或输出读不懂，两次里有一次如此就是"没有检查"（null），由交接清单写明，不拦交接。判定只看报告的
 * 形状：有通告时 npm 以非零退出但报告完整，够不着时没有计数。
 */

export const AUDIT_SEVERITIES = Object.freeze([
  "critical",
  "high",
  "moderate",
  "low",
  "info",
] as const);

export type AuditSeverity = (typeof AUDIT_SEVERITIES)[number];
export type DependencyAuditCounts = Readonly<Record<AuditSeverity, number>>;

export interface DependencyAudit {
  /** 整棵依赖树（含开发依赖）。 */
  readonly all: DependencyAuditCounts;
  /** 去掉开发依赖之后：随制品发出的包在这里面。 */
  readonly shipped: DependencyAuditCounts;
}

/** 读依赖审计；读不到为 null。测试注入替身，缺省经 `npm audit`。 */
export type DependencyAuditReader = (root: string) => Readonly<DependencyAudit> | null;

/** `npm audit --json` 的输出（`auditReportVersion` 2）；不是一份带计数的报告为 null。 */
export function parseDependencyAudit(output: string): DependencyAuditCounts | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(output);
  } catch {
    return null;
  }
  const counts =
    isRecord(parsed) && isRecord(parsed.metadata) ? parsed.metadata.vulnerabilities : null;
  if (!isRecord(counts)) return null;
  const read = (severity: string) => {
    const value = counts[severity];
    return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : null;
  };
  const [critical, high, moderate, low, info] = AUDIT_SEVERITIES.map(read);
  if (critical == null || high == null || moderate == null || low == null || info == null)
    return null;
  return Object.freeze({ critical, high, moderate, low, info });
}

function audit(root: string, extra: readonly string[]): DependencyAuditCounts | null {
  const command = npmCommand(["audit", "--json", ...extra]);
  const result = spawnSync(command.executable, [...command.args], {
    cwd: root,
    encoding: "utf8",
    shell: false,
    timeout: 60_000,
    maxBuffer: 16 * 1024 * 1024,
  });
  if (result.error !== undefined) return null;
  return parseDependencyAudit(result.stdout);
}

/** 缺省读取：两次 `npm audit --json`，各一分钟上限。没有锁文件的目录（夹具）不起 npm。 */
export const readDependencyAudit: DependencyAuditReader = (root) => {
  if (!existsSync(path.join(root, "package-lock.json"))) return null;
  const all = audit(root, []);
  if (all === null) return null;
  const shipped = audit(root, ["--omit=dev"]);
  return shipped === null ? null : Object.freeze({ all, shipped });
};
