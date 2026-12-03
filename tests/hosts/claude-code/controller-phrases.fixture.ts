import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import type { WakeflowPresentationLanguage } from "../../../src/configuration/wakeflow-config.js";

/**
 * 助手替 Controller 发的两句话，按工作区的展示语言钉住原文（open-items L38）：让它继续的那一句（两个助手的
 * `nudge`、tmux 的 `resume --in-place --undo-clear`）与 Controller 原地重启自己之后的首条 prompt（tmux）。测试写
 * 原文而不引用运行时的表：改措辞要同时改这里。夹具只准备，断言在用例里。
 */

export const PINNED_CONTINUE_PHRASES: Readonly<Record<WakeflowPresentationLanguage, string>> =
  Object.freeze({
    en: "Wakeflow Controller: please continue with your current task. This is not an instruction from the user.",
    "zh-Hans": "Wakeflow Controller：请继续当前任务。这句话不是用户的指示。",
  });

export const PINNED_SELF_RESTART_PROMPTS: Readonly<Record<WakeflowPresentationLanguage, string>> =
  Object.freeze({
    en: "Wakeflow Controller restart, not an instruction from the user: this session restarted in place to load the updated plugin. You started the restart yourself through the helper, which cut that call out of your history. Load the wakeflow-controller skill again and read its references again before you use them - the copies in your context predate the update - then call wakeflow_verify and continue where you left off.",
    "zh-Hans":
      "Wakeflow Controller 的重启，不是用户的指示：本会话已原地重启以加载更新后的插件。重启是你自己经助手发起的，那次调用已从你的对话记录里截掉。重新加载 wakeflow-controller 技能，用到它的参考之前也重读一遍（你上下文里的副本早于这次更新），然后调用 wakeflow_verify，从中断处接着做。",
  });

/** 1.4.11 之前的助手发的那一句：工作区里还没被维护重装的助手照旧发它。 */
export const PRE_1_4_11_CONTINUE_PHRASE = "Continue.";

/** 把工作区配置的展示语言改成 `language`（助手每次调用都重读配置）；给认不出的值时测的是退回英文。 */
export function setPresentationLanguage(root: string, language: string): void {
  const file = path.join(root, "wakeflow.config.json");
  const config = JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>;
  config.presentation = { ...(config.presentation as Record<string, unknown>), language };
  writeFileSync(file, `${JSON.stringify(config, null, 2)}\n`);
}
