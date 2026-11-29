import type { KnipConfig } from "knip";

/**
 * 两道未用代码检查共用这一份入口与项目。`check:unused`（默认模式）把测试也算作使用方；
 * `check:unused:production`（`--production`）只认带 `!` 的生产入口与项目，列出只有测试在用的导出。
 * 生产模式下文件内的使用也不算，否则只为测试而导出、本文件里也用到的名字会混进来；默认模式照旧
 * 只豁免文件内使用的类型与接口。
 */
export default ({ production }: { readonly production?: boolean }): KnipConfig => ({
  ignoreExportsUsedInFile: production === true ? true : { interface: true, type: true },
  workspaces: {
    ".": {
      entry: [
        "src/entrypoints/codex-wakeflow-mcp.ts!",
        "src/entrypoints/claude-code-wakeflow-mcp.ts!",
        "src/entrypoints/wakeflow-hook-observer.ts!",
        // 两个宿主的 hook 观察 profile：没有源码导入它们，制品的 hook launcher 加载并交给观察器（主题 C 批 K2）。
        "src/hosts/codex/codex-hook-observation.ts!",
        "src/hosts/claude-code/claude-code-hook-observation.ts!",
        "src/hosts/codex/codex-hook-fragment.ts!",
        "src/hosts/codex/codex-process-launch-profile.ts!",
        "src/hosts/claude-code/claude-code-hook-fragment.ts!",
        "src/hosts/claude-code/claude-code-mcp-configuration.ts!",
        "src/hosts/codex/codex-agent-text-profile.ts!",
        "src/hosts/claude-code/claude-code-agent-text-profile.ts!",
        "src/hosts/claude-code/assets/desktop.mjs!",
        "src/hosts/claude-code/assets/statusline.mjs!",
        "src/hosts/claude-code/assets/tmux.mjs!",
        "tooling/architecture/check-dependencies.ts!",
        "tooling/codegen/schema-types.ts!",
        "tooling/codegen/helper-assets.ts!",
        "tooling/codegen/refusal-reference.ts!",
        "tooling/testing/run-typescript-tests.ts!",
        "tooling/cli.ts!",
        "tooling/artifacts/build-plugin-artifacts.ts!",
        "tooling/artifacts/check-plugin-artifacts.ts!",
        "tooling/artifacts/inspect-local-installation.ts!",
        "tooling/artifacts/smoke-plugin-artifacts.ts!",
        "tooling/release/check-release-consistency.ts!",
        "tests/**/*.test.ts",
        "tests/**/*.manual.ts",
        "tests/scenarios/*.ts",
      ],
      project: ["src/**/*.ts!", "src/**/*.mjs!", "tooling/**/*.ts!", "tests/**/*.ts"],
      ignore: ["src/contracts/generated/**"],
      ignoreBinaries: ["mkfifo"],
      // knip 的 Node 插件因为有脚本跑 `node --test` 而启用，它把 `**/test-*.ts` 当作测试入口：`src` 里名字以
      // `test-` 开头的模块（测试步骤的词汇、测试目标的结果与报告、测试执行的尝试）因此从来没有被查过导出。
      // 测试入口在上面已经逐类列出，插件不再添加别的，关掉它（1.4.5 主题 D 批 4）。
      node: false,
    },
  },
  // 生产模式里有意留下、只有测试在调用的导出，一个文件一条理由（knip 只在根上读 ignoreIssues）。
  ignoreIssues:
    production === true
      ? {
          // observeGitAncestry：已审过、有测试的祖先查询，等 open-items K10 ② 接上。
          "src/foundation/git/git-commit-observation.ts": ["exports"],
          // readHostHookObservationsInterleaved：修剪与观察并发的测试缝（§13.97 D7c），要用本模块私有的读取路径。
          "src/kernel/hook-observations.ts": ["exports"],
        }
      : {},
});
