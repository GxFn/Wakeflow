import { lstatSync, readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

/**
 * Wakeflow Tooling / Codegen：在进程内核对登记簿（open-items D31）。生成器是不经编译的 `.mjs`，这里像它的
 * 测试一样按路径从被核对的检出里加载：批次词表写在生成器里，开一版时与版本输入同一笔改，所以核对用的总是
 * 那个检出自己的生成器。`wf handoff` 的 `register` 一项按当前版本核对并比较生成块（同生成器的 `check`）；
 * `wf release bump` 按要开的新版本只核对标记，列出那一笔要一起改的条目。
 */

export const REGISTER_GENERATOR_PATH = "tooling/codegen/open-items-register.mjs";
const VERSION_INPUT_PATH = "assets/release/version.json";

interface RegisterGenerator {
  readonly REGISTER_RELATIVE: string;
  readonly checkRegister: (text: string, version: string) => readonly string[];
  readonly renderRegister: (text: string) => string;
}

export type RegisterInspection =
  | Readonly<{ state: "absent" | "unavailable"; detail: string }>
  | Readonly<{ state: "checked"; register: string; version: string; problems: readonly string[] }>;

function isGenerator(value: unknown): value is RegisterGenerator {
  if (value === null || typeof value !== "object") return false;
  const loaded = value as Record<string, unknown>;
  return (
    typeof loaded.REGISTER_RELATIVE === "string" &&
    typeof loaded.checkRegister === "function" &&
    typeof loaded.renderRegister === "function"
  );
}

function currentVersion(root: string): string | null {
  try {
    const parsed: unknown = JSON.parse(readFileSync(path.join(root, VERSION_INPUT_PATH), "utf8"));
    const version = (parsed as { version?: unknown } | null)?.version;
    return typeof version === "string" && version !== "" ? version : null;
  } catch {
    return null;
  }
}

/**
 * 登记簿在 `version`（缺省为版本输入里的当前版本）下的问题；`compareBlock` 时再比较生成块与生成结果。检出里
 * 没有生成器是 `absent`；生成器、登记簿或版本输入读不到是 `unavailable`，核对没有执行。
 */
export async function inspectRegister(
  root: string,
  options: Readonly<{ version?: string; compareBlock?: boolean }> = {},
): Promise<RegisterInspection> {
  const file = path.join(root, REGISTER_GENERATOR_PATH);
  if (lstatSync(file, { throwIfNoEntry: false })?.isFile() !== true)
    return { state: "absent", detail: `no ${REGISTER_GENERATOR_PATH}; nothing to check` };
  let generator: unknown;
  try {
    generator = await import(pathToFileURL(file).href);
  } catch {
    generator = null;
  }
  if (!isGenerator(generator))
    return { state: "unavailable", detail: `${REGISTER_GENERATOR_PATH} could not be loaded` };
  let text: string;
  try {
    text = readFileSync(path.join(root, generator.REGISTER_RELATIVE), "utf8");
  } catch {
    return { state: "unavailable", detail: `${generator.REGISTER_RELATIVE} is unreadable` };
  }
  const version = options.version ?? currentVersion(root);
  if (version === null)
    return { state: "unavailable", detail: `${VERSION_INPUT_PATH} gives no version` };
  const problems = [...generator.checkRegister(text, version)];
  if (options.compareBlock === true) {
    let rendered: string | null;
    try {
      rendered = generator.renderRegister(text);
    } catch {
      rendered = null;
    }
    if (rendered === null)
      problems.push(`${generator.REGISTER_RELATIVE}: generated block not found`);
    else if (rendered !== text)
      problems.push("the generated block is stale: run npm run register:build");
  }
  return { state: "checked", register: generator.REGISTER_RELATIVE, version, problems };
}

/** 前 `maximum` 条，多出来的数成一行（交接各项的细节也经它截断）。 */
export function firstProblems(problems: readonly string[], maximum: number): string[] {
  return problems.length > maximum
    ? [...problems.slice(0, maximum), `… ${problems.length - maximum} more`]
    : [...problems];
}
