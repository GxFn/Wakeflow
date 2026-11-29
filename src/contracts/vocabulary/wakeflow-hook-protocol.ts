/**
 * Wakeflow Contracts / Vocabulary：插件 hook 的启动协议（gate-log §13.97 D1、D5；ADR-0020 的 2026-11-16 补充）。
 *
 * 两宿主的 hook 片段按这些字面量启动制品里的 `hooks/observe.mjs`，观察器与写守卫按同一组字面量认出这一次
 * 调用：argv 是一个标记加 `--host <宿主>`，标记决定是观察还是写守卫。stdin 的上限两种调用共用：进程入口按它
 * 读 stdin，再交给认出标记的那一个。字面量进了宿主的 hook 配置字节（Codex 按定义哈希记录信任），改一个字
 * 就要重新信任，所以它们只在这里写一次。
 *
 * 本模块不导入任何模块：观察器的闭包只收这样的模块（D1）。
 */

/** 观察调用的标记。 */
export const WAKEFLOW_HOOK_OBSERVER_MARKER = "--wakeflow-hook-observer-v1" as const;

/** 写守卫调用的标记：同一个脚本，`PreToolUse` 上由 Claude Code 的片段带着它启动。 */
export const WAKEFLOW_WRITE_GUARD_MARKER = "--wakeflow-write-guard-v1" as const;

/** 标记之后的参数名，其后是宿主标识。 */
export const WAKEFLOW_HOOK_HOST_ARGUMENT = "--host" as const;

/** 制品根之下的 hook 脚本。 */
export const WAKEFLOW_HOOK_SCRIPT_PATH = "hooks/observe.mjs" as const;

/** stdin 的上限：`Write` 的 `tool_input` 带整份内容，超过的调用读不出，观察记 `stdin-too-large`、写守卫放行。 */
export const WAKEFLOW_HOOK_STDIN_MAXIMUM_BYTES = 4 * 1024 * 1024;
