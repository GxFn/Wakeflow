/**
 * 级别 0（纯逻辑，放在 tests/tooling 下是因为被测的是维护者工具）：登记簿 `docs/references/open-items.md`
 * 的一致性（1.4.12 批 D0）。每个条目恰好一个合乎格式的标记，像条目而解析不了的行不放过；编号全表唯一、在各节
 * 里按次序；开放与部分的去处不早于当前版本（`assets/release/version.json`），当前版本带它的批次词、别的版本
 * 不带，`之后` 只跟 1.5.0；关闭的带依据；开头的生成块等于 `tooling/codegen/open-items-register.mjs` 现在生成
 * 的。生成器是不经编译的 `.mjs`（同 `tooling/build-lock.mjs`），这里按路径动态加载。只读三个仓库文件，不起
 * 子进程，不写盘。
 */
import { deepEqual, equal, ok } from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";

interface RegisterTool {
  readonly REGISTER_RELATIVE: string;
  readonly checkRegister: (text: string, version: string) => readonly string[];
  readonly renderRegister: (text: string) => string;
}

const ROOT = process.cwd();
const TOOL_URL = pathToFileURL(path.join(ROOT, "tooling/codegen/open-items-register.mjs")).href;
const tool = (await import(TOOL_URL)) as RegisterTool;
const register = readFileSync(path.join(ROOT, tool.REGISTER_RELATIVE), "utf8");
const release = JSON.parse(readFileSync(path.join(ROOT, "assets/release/version.json"), "utf8"));
const version = (release as { readonly version: string }).version;

test("每个条目恰好一个合乎格式的标记，编号唯一且在各节里按次序，去处合乎写法，关闭的带依据", () => {
  deepEqual(tool.checkRegister(register, version), []);
});

test("开头的生成块等于生成器现在的输出（改了标记之后跑 npm run register:build）", () => {
  equal(register, tool.renderRegister(register));
});

test("检查认得出重号、缺标记、不带依据的关闭、解析不了的条目行与各种不合写法的去处", () => {
  const sample = [
    "## A. 节",
    "- **A1** [低] 〔开放｜1.4.11 E1｜核心〕 排进更早的版本",
    "- **A2** [低] 没有标记",
    "- **A2** [低] 〔已关闭｜很久以前〕 重号，依据也不对",
    "- **A3** [低] 〔部分｜下一版｜核心〕 去处不在清单里",
    "- **A4** [低] 〔开放｜1.4.12 之后｜核心〕 之后跟错了版本",
    "- **A5** [低] 〔开放｜1.4.13 之后｜核心〕 之后跟错了版本",
    "- **A6** [低] 〔开放｜1.4.12 ZZ9｜核心〕 批次词不在清单里",
    "- **A7** [低] 〔开放｜1.4.14 Codex 一轮｜核心〕 别的版本带了批次词",
    "- **A8** [低] 〔开放｜1.4.12｜核心〕 当前版本没带批次词",
    "  - **A9** [低] 〔开放｜搁置｜核心〕 缩进了",
    "- **A10a** [低] 〔开放｜搁置｜核心〕 编号带了字母",
    "- **A11** [低] 〔开放｜1.4.12 E1｜核心〕 这一行没有问题",
    "- **A12** [低] 〔开放｜1.5.0 之后｜核心〕 这一行也没有问题",
    "-**A13** [低] 〔开放｜搁置｜核心〕 短横后面没有空格",
    "- ** A14** [低] 〔开放｜搁置｜核心〕 星号后面多了空格",
    "1. **A15** [低] 〔开放｜搁置｜核心〕 写成了编号列表",
  ].join("\n");
  const problems = tool.checkRegister(sample, "1.4.12");
  const all = problems.join("\n");
  for (const expected of [
    "A1 (line 2): slot 1.4.11 E1 is earlier than the current version 1.4.12",
    "A2 (line 3): needs exactly one well-formed marker",
    "A2 (line 4): id defined twice",
    "A2 (line 4): closed without a citation",
    "A3 (line 5): slot 下一版 is not one of",
    "A4 (line 6): slot 1.4.12 之后: the current version names one of its batches",
    "A5 (line 7): slot 1.4.13 之后: only the current version 1.4.12 takes a batch word",
    "A6 (line 8): slot 1.4.12 ZZ9: the current version names one of its batches",
    "A7 (line 9): slot 1.4.14 Codex 一轮: only the current version 1.4.12 takes a batch word",
    "A8 (line 10): slot 1.4.12: the current version names one of its batches",
    "line 11: looks like an entry but does not parse",
    "line 12: looks like an entry but does not parse",
    "line 15: looks like an entry but does not parse",
    "line 16: looks like an entry but does not parse",
    "line 17: looks like an entry but does not parse",
  ]) {
    ok(all.includes(expected), `${expected}\n${all}`);
  }
  equal(
    problems.filter((problem) => problem.startsWith("A11") || problem.startsWith("A12")).length,
    0,
  );
});
