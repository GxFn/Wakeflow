import { deepEqual } from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

/**
 * 级别 4（tooling 目录的缺省级别；做的事是 0 级的纯静态扫描：只读 `src/` 的文本，不写盘、不起子进程）：
 * 工具读结果审查快照只有一种回答（open-items G17，主题 C 批 N）。
 *
 * 快照重建不出时，工具的公开回答是 `io-failure/result-review-snapshot`，位置由调用方给出：能力切片经
 * `readDemandResultReviewSnapshotAt` 或 `deriveDemandRouteNext` 读快照，不直接调用不翻译错误的
 * `readDemandResultReviewSnapshot`（此前六个切片各自映射，答出不同的码、原因与位置）。直接调用只留在治理层（读取器
 * 本身与路由）与 `application/observation`（status 的观察把读不出记成问题，不拒绝）。注释不计，只数代码。
 */

const ALLOWED_PREFIXES = Object.freeze(["src/governance/", "src/application/observation/"]);
const DIRECT_READER = /\breadDemandResultReviewSnapshot\b/u;

function sourceFiles(directory: string, out: string[] = []): string[] {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== "generated") sourceFiles(absolute, out);
    } else if (entry.name.endsWith(".ts")) out.push(absolute);
  }
  return out;
}

/** 去掉块注释与行注释：查的是代码里的调用，不是解释它的文字。 */
function codeOnly(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//gu, "").replace(/(^|[^:"'`])\/\/[^\n]*/gu, "$1");
}

test("只有治理层与 application/observation 直接调用 readDemandResultReviewSnapshot；能力切片经 …At 读取器或路由函数读快照（G17）", () => {
  const root = process.cwd();
  const outside = sourceFiles(path.join(root, "src"))
    .map((file) => path.relative(root, file).split(path.sep).join("/"))
    .filter((file) => !ALLOWED_PREFIXES.some((prefix) => file.startsWith(prefix)))
    .filter((file) => DIRECT_READER.test(codeOnly(readFileSync(path.join(root, file), "utf8"))));
  deepEqual(outside, []);
});
