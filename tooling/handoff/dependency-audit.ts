import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { isRecord } from "../verification/files.js";
import { npmCommand } from "../verification/process.js";

/**
 * Wakeflow Tooling / Handoff：`npm audit` 的读取端（1.4.6 技术升级计划第 4 项）。
 *
 * 1.4.6 开头的清点里 `npm audit` 报了 6 项而没有任何一步会去读它。这里只读：起一次 `npm audit --json`，
 * 取报告里按严重程度的计数。没有锁文件、注册表够不着、超时或输出读不懂，一律是"没有检查"（null），
 * 由交接清单写明，不拦交接。判定只看报告的形状：有通告时 npm 以非零退出但报告完整，够不着时没有计数。
 */

export const AUDIT_SEVERITIES = Object.freeze([
  "critical",
  "high",
  "moderate",
  "low",
  "info",
] as const);

export type DependencyAuditCounts = Readonly<Record<(typeof AUDIT_SEVERITIES)[number], number>>;

/** 读依赖审计；读不到为 null。测试注入替身，缺省经 `npm audit`。 */
export type DependencyAuditReader = (root: string) => DependencyAuditCounts | null;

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

/** 缺省读取：`npm audit --json`，一分钟上限。没有锁文件的目录（夹具）不起 npm。 */
export const readDependencyAudit: DependencyAuditReader = (root) => {
  if (!existsSync(path.join(root, "package-lock.json"))) return null;
  const command = npmCommand(["audit", "--json"]);
  const result = spawnSync(command.executable, [...command.args], {
    cwd: root,
    encoding: "utf8",
    shell: false,
    timeout: 60_000,
    maxBuffer: 16 * 1024 * 1024,
  });
  if (result.error !== undefined) return null;
  return parseDependencyAudit(result.stdout);
};
