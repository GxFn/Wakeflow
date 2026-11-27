/**
 * 0 级纯逻辑测试：旧错误码家族表 `src/kernel/legacy-error-families.ts` 与源码里声明的模块错误码（1.4.5
 * 主题 B 的默认家族）。读仓库里的源码文本，清点 `readonly code = "…"` 声明（实例字段与
 * `static override readonly code` 两种写法）：每个声明的码都以 `wakeflow-` 开头（边界只认这个形状，
 * open-items G18），每个 `ModuleError` 子类都声明自己的码，foundation 与 contracts 声明的每个码都在表里，
 * 表里的每个码都有声明，中间层的码只在家族不同于默认时列出（逐类登记这一步随之没有，open-items L15）。
 */
import { deepEqual, equal, ok } from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import { isWakeflowErrorCode } from "../../src/contracts/vocabulary/wakeflow-error-code.js";
import {
  LEGACY_ERROR_CODE_FAMILIES,
  LEGACY_ERROR_DEFAULT_FAMILY,
} from "../../src/kernel/legacy-error-families.js";

const SOURCE_ROOT = path.join(process.cwd(), "src");
/** 码必须逐个决定家族的层；别的层（中间层）的码归默认家族。 */
const LISTED_LAYERS: ReadonlySet<string> = new Set(["foundation", "contracts"]);
/** 与 `translateLegacyError` 认的形状相同：不是这个形状的码在边界上不被翻译。 */
const MODULE_CODE = /^wakeflow-[a-z0-9]+(?:-[a-z0-9]+)*$/u;
// 声明可能被格式器折成两行（`readonly code =\n    "…"`），所以等号后允许任意空白（§13.171）。
const CODE_DECLARATION = /readonly code =\s*"([^"]*)"/gu;
// `ModuleError` 子类的第一个成员是它的静态码；漏写不是编译错误（TypeScript 没有抽象静态成员）。
const MODULE_ERROR_CLASS =
  /class (\w+) extends ModuleError<[^{]*\{\s*(static override readonly code =)?/gu;

interface CodeDeclaration {
  readonly code: string;
  readonly layer: string;
  readonly file: string;
}

function sourceFiles(directory: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== "generated") files.push(...sourceFiles(absolute));
    } else if (entry.name.endsWith(".ts")) files.push(absolute);
  }
  return files;
}

function scanSource(): {
  readonly declarations: readonly CodeDeclaration[];
  readonly codelessClasses: readonly string[];
} {
  const declarations: CodeDeclaration[] = [];
  const codelessClasses: string[] = [];
  for (const absolute of sourceFiles(SOURCE_ROOT)) {
    const text = readFileSync(absolute, "utf8");
    const file = path.relative(SOURCE_ROOT, absolute);
    const layer = file.split(path.sep)[0] ?? "";
    for (const match of text.matchAll(CODE_DECLARATION)) {
      declarations.push({ code: match[1] ?? "", layer, file });
    }
    for (const match of text.matchAll(MODULE_ERROR_CLASS)) {
      if (match[2] === undefined) codelessClasses.push(`${file}: ${match[1] ?? ""}`);
    }
  }
  return { declarations, codelessClasses };
}

const { declarations, codelessClasses } = scanSource();
const listed = (code: string): boolean => Object.hasOwn(LEGACY_ERROR_CODE_FAMILIES, code);

test("每个声明的模块错误码都以 wakeflow- 开头，每个 ModuleError 子类都声明自己的码", () => {
  ok(declarations.length > 100, "the inventory scan found the module error classes");
  deepEqual(
    declarations
      .filter(({ code }) => !MODULE_CODE.test(code))
      .map(({ file, code }) => `${file}: ${code}`),
    [],
  );
  deepEqual(codelessClasses, []);
});

test("foundation 与 contracts 声明的每个码都在表里，表里的每个码都有声明，每个值都是封闭码", () => {
  deepEqual(
    declarations
      .filter(({ layer, code }) => LISTED_LAYERS.has(layer) && !listed(code))
      .map(({ file, code }) => `${file}: ${code}`),
    [],
  );
  const declared = new Set(declarations.map(({ code }) => code));
  deepEqual(
    Object.keys(LEGACY_ERROR_CODE_FAMILIES).filter((code) => !declared.has(code)),
    [],
  );
  for (const [code, family] of Object.entries(LEGACY_ERROR_CODE_FAMILIES)) {
    ok(isWakeflowErrorCode(family), `${code} maps to a closed code`);
  }
  equal(LEGACY_ERROR_CODE_FAMILIES["wakeflow-kernel-file-lock"], "io-failure");
  equal(LEGACY_ERROR_CODE_FAMILIES["wakeflow-json-value"], "unexpected");
  equal(LEGACY_ERROR_CODE_FAMILIES["wakeflow-rooted-read-write-scope"], "io-failure");
});

test("中间层的码只在家族不同于默认时列出；表外的码归默认家族 precondition-failed", () => {
  equal(LEGACY_ERROR_DEFAULT_FAMILY, "precondition-failed");
  deepEqual(
    declarations
      .filter(
        ({ layer, code }) =>
          !LISTED_LAYERS.has(layer) &&
          listed(code) &&
          LEGACY_ERROR_CODE_FAMILIES[code] === LEGACY_ERROR_DEFAULT_FAMILY,
      )
      .map(({ file, code }) => `${file}: ${code}`),
    [],
  );
  ok(declarations.some(({ code }) => code === "wakeflow-demand-aggregate-state"));
  equal(listed("wakeflow-demand-aggregate-state"), false);
  equal(LEGACY_ERROR_CODE_FAMILIES["wakeflow-maintenance-writer"], "invalid-request");
});
