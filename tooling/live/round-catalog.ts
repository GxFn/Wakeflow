import type { LiveRound } from "./round-vocabulary.js";
import { DESKTOP_1_4_11 } from "./rounds/desktop-1.4.11.js";
import { DESKTOP_1_4_12 } from "./rounds/desktop-1.4.12.js";
import { TMUX_1_4_11 } from "./rounds/tmux-1.4.11.js";
import { TMUX_1_4_11_SUPPLEMENT } from "./rounds/tmux-1.4.11-supplement.js";
import { TMUX_1_4_12 } from "./rounds/tmux-1.4.12.js";
import { WALK_1_4_11 } from "./rounds/walk-1.4.11.js";
import { WALK_1_4_12 } from "./rounds/walk-1.4.12.js";

/** 提交的各轮：开始标记按 `id` 点名其中一轮。新的一轮加在这里。 */
export const LIVE_ROUNDS: readonly LiveRound[] = Object.freeze([
  TMUX_1_4_11,
  WALK_1_4_11,
  DESKTOP_1_4_11,
  TMUX_1_4_11_SUPPLEMENT,
  TMUX_1_4_12,
  WALK_1_4_12,
  DESKTOP_1_4_12,
]);

export function liveRoundById(id: string): LiveRound | null {
  return LIVE_ROUNDS.find((round) => round.id === id) ?? null;
}
