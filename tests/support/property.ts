import { AssertionError } from "node:assert/strict";
import path from "node:path";
import type { TestContext } from "node:test";
import fc from "fast-check";
import { modelTestOptions } from "../../tooling/testing/model-options.js";
import { persistModelCounterexample } from "./model-counterexample.js";

/**
 * 性质与对拍测试的共用外壳（1.4.12 T0a，调研 s8 §2.0 与 §5）。每条性质声明自己在门里跑几次；种子是共用的
 * `WAKEFLOW_MODEL_SEED`（门里固定），`WAKEFLOW_MODEL_SCALE` 只在本地探索时把次数放大（上限 100,000 次）；不设时间
 * 上限，次数与结论不随机器负载变。失败时把反例落盘到 `.build/model/<name>.json`，消息里给出缩减后的反例与回放的
 * 一行：`WAKEFLOW_MODEL_ONLY` 点名这一条性质时 `WAKEFLOW_MODEL_PATH` 才对它生效。断言失败照常抛出，没有重试。
 * 返回实际跑的次数（含固定用例），给覆盖率的断言当分母。
 */
const RUNS_MAXIMUM = 100_000;

export async function assertProperty<Ts>(
  t: TestContext,
  name: string,
  property: fc.IRawProperty<Ts>,
  gateRuns: number,
  examples: readonly Ts[] = [],
): Promise<number> {
  const options = modelTestOptions(process.env, name);
  const numRuns = Math.min(gateRuns * options.scale, RUNS_MAXIMUM);
  const details = await fc.check(property, {
    seed: options.seed,
    numRuns,
    examples: [...examples],
    ...(options.path === undefined ? {} : { path: options.path, endOnFailure: true }),
  });
  t.diagnostic(JSON.stringify({ property: name, seed: details.seed, numRuns: details.numRuns }));
  if (!details.failed) return details.numRuns;
  const persisted = persistModelCounterexample(process.cwd(), name, details) !== null;
  const error = details.errorInstance;
  // 跑的是编译输出；回放给它的源文件（与测试运行器同一条映射）。
  const source = path
    .relative(process.cwd(), t.filePath ?? "")
    .split(path.sep)
    .join("/")
    .replace(/^\.build\/tests\/(.*)\.js$/u, "tests/$1.ts");
  throw new AssertionError({
    message:
      `${name}: replay with WAKEFLOW_MODEL_ONLY=${name} WAKEFLOW_MODEL_SEED=${details.seed} ` +
      `WAKEFLOW_MODEL_PATH=${details.counterexamplePath} npm run test:typescript:focused -- ${source}` +
      `${persisted ? ` (counterexample in .build/model/${name}.json)` : ""}\n` +
      `${fc.defaultReportMessage(details) ?? ""}\n` +
      `Got error: ${(error instanceof Error ? error.message : String(error)).slice(0, 2048)}`,
  });
}
