import { mkdirSync, writeFileSync } from "node:fs";
import nodePath from "node:path";
import fc from "fast-check";

/**
 * 模型与性质测试失败时把反例落盘（§13.169 批次 5）：fast-check 的 seed、配置的次数、path、缩减次数与缩减后的反例
 * 文本写到 `.build/model/<name>.json`，CI 随报告上传。门的种子固定（1.4.12 T0a），失败照文件里的 seed 与 path 在本地
 * 回放（`WAKEFLOW_MODEL_SEED` + `WAKEFLOW_MODEL_PATH`，具名性质另加 `WAKEFLOW_MODEL_ONLY`）。收的是 `fc.check` 的运行
 * 结果，不从失败文本里取。只写失败；写不了不吞异常本身。
 */
export function persistModelCounterexample<Ts>(
  repositoryRoot: string,
  name: string,
  details: fc.RunDetails<Ts>,
): string | null {
  if (!/^[a-z][a-z0-9-]{0,63}$/u.test(name)) return null;
  const record = {
    kind: "WakeflowModelCounterexample",
    name,
    seed: details.seed,
    numRuns: details.runConfiguration.numRuns ?? details.numRuns,
    path: details.counterexamplePath,
    numShrinks: details.numShrinks,
    counterexample:
      details.counterexample === null ? null : fc.stringify(details.counterexample).slice(0, 4096),
    recordedAt: new Date().toISOString(),
  };
  try {
    const directory = nodePath.join(repositoryRoot, ".build", "model");
    mkdirSync(directory, { recursive: true });
    const file = nodePath.join(directory, `${name}.json`);
    writeFileSync(file, `${JSON.stringify(record, null, 2)}\n`);
    return file;
  } catch {
    return null;
  }
}
