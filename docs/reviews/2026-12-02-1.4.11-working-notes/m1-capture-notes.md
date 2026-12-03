# M1 capture: which inputs carry the current permission mode, effort and model

Run 2026-12-02 21:06-21:10 UTC, Claude Code 2.1.333, WakeflowTestWorkspace9, own tmux server (`-L wfm1`),
cleaned environment, `--settings <scratch>/capture-settings.json` (hooks + statusLine). Launch:
`--model opus --effort high --permission-mode acceptEdits`. Raw captures: `m1/*.jsonl` (stay in scratch).
`~/.claude/settings.json` sha256 identical before and after. No trust, login or permission prompt appeared.

## Table (key names exactly as captured; "-" = key absent)

| # | Input (moment) | Permission mode | Effort | Model |
|---|---|---|---|---|
| 1 | SessionStart `source: "startup"` | - | - | `model`: `"claude-opus-5-5"` (resolved id, string) |
| 2 | statusline, start (before Shift+Tab) | - | `effort.level`: `"high"` | `model.id`: `"claude-opus-5-5"`, `model.display_name`: `"Opus 5.5"` |
| 3 | UserPromptSubmit, turn 1 | `permission_mode`: `"acceptEdits"` | - | - |
| 4 | Stop, turn 1 | `permission_mode`: `"acceptEdits"` | `effort`: `{"level":"high"}` | - |
| 5 | statusline, ~1.3 s after Shift+Tab (screen: "plan mode on") | - | `effort.level`: `"high"` | `model.id` as row 2 |
| 6 | UserPromptSubmit, turn 2 | `permission_mode`: `"plan"` | - | - |
| 7 | Stop, turn 2 | `permission_mode`: `"plan"` | `effort`: `{"level":"high"}` | - |
| 8 | PreToolUse (`tool_name: "Bash"`, pwd) | `permission_mode`: `"plan"` | `effort`: `{"level":"high"}` | - |
| 9 | SessionEnd `reason: "clear"` | - | - | - |
| 10 | SessionStart `source: "clear"` (new session_id) | - | - | - (omitted) |
| 11 | statusline after /clear (new session_id) | - | `effort.level`: `"high"` | `model.id`: `"claude-opus-5-5"` |
| 12 | UserPromptSubmit / Stop after /clear | `"plan"` / `"plan"` | - / `{"level":"high"}` | - |
| 13 | SessionEnd `reason: "prompt_input_exit"` (/exit) | - | - | - |
| 14 | SessionStart `source: "resume"` (no flags) | - | - | - (omitted) |
| 15 | statusline after resume | - | `effort.level`: `"medium"` | `model.id`: `"claude-opus-5-5"` |
| 16 | UserPromptSubmit / Stop after resume | `"plan"` / `"plan"` | - / `{"level":"medium"}` | - |

Not captured: Notification and PermissionRequest (pwd ran in plan mode without a prompt, so no prompt
and no Escape were needed); PostModelSwitch (hooked, did not fire on resume).
The status line input never has a permission-mode key in any run (only `fast_mode`, `thinking.enabled`,
`output_style.name` are mode-like). SessionStart and SessionEnd never carry mode or effort.
Resume SessionStart adds `seconds_since_last_response`, `context_tokens`, `prompt_cache_likely_expired`,
`estimated_cache_write_usd`.

## After Shift+Tab
The status line re-ran about 1.3 s after the key (mode change is a documented trigger), but its input is
identical except `cost.total_duration_ms`: it cannot show the mode. The new mode first appeared in the
next UserPromptSubmit (row 6) and then in every hook of that turn (PreToolUse, Stop). While the window is
idle, no captured input reports a mode change.

## After /clear and after --resume without flags
- /clear (same process): new session_id; mode stays `plan` (screen, UserPromptSubmit, Stop); effort stays
  `high` (status line, Stop); model stays `claude-opus-5-5` (status line only; SessionStart omits `model`).
- `--resume <post-clear id>` with only `--settings`: mode restored to `plan` (screen footer, UserPromptSubmit,
  Stop). Effort NOT restored: `medium` (status line, Stop; screen "medium · /effort"), which is the documented
  Opus 5.5 default, although the transcript recorded `effort: "high"` on the earlier requests. Model reported
  `claude-opus-5-5` (status line); inconclusive whether restored, because the user's default model is also an
  Opus alias (checked as a boolean only) and no PostModelSwitch fired.
- Aside: the transcript JSONL holds per-entry `permissionMode`, `effort`, `perTurnEffort`, `requestedModel`
  (internal format; the sessions page says it changes between versions).

## What the documentation says (and where the capture differs)
- Hooks, https://code.claude.com/docs/en/hooks: common fields include `permission_mode` ("Not all events
  receive this field") and `effort` (`level`; "Present for PreToolUse, PostToolUse, Stop, SubagentStop, and
  other events with a tool-use context"); `$CLAUDE_EFFORT` same level. Model: "Only SessionStart hooks can
  receive a `model` field, and Claude Code doesn't always include it"; may be omitted "after /clear or when a
  session is restored through conversation recovery". PreModelSwitch/PostModelSwitch carry `from_model`/
  `to_model` (resolved ids) and `requested_model` (alias); PostModelSwitch `source: "resume"` is "the model
  restored on resume". Capture matches; differences: SessionStart also omitted `model` on a plain `--resume`,
  and PostModelSwitch did not fire on resume (probably no change to restore).
- Status line, https://code.claude.com/docs/en/statusline: fields `model.id`, `model.display_name`,
  `effort.level` ("A level you change shows here even before it starts"; absent when the model lacks effort);
  no permission-mode field is documented, yet "The permission mode changes" is an update trigger; runs once at
  start "including when you resume one"; 300 ms debounce. Capture matches (doc example shows
  `display_name: "Opus"`, captured `"Opus 5.5"`).
- Settings, https://code.claude.com/docs/en/settings: `--settings` sits above user/project/local files;
  lists merge. Capture: our statusLine replaced the workspace's local one; our hooks ran.
- Sessions, https://code.claude.com/docs/en/sessions: `--resume <id>` from a terminal restores the model and
  the permission mode; `--settings` must be passed again on resume. Effort is not mentioned; capture shows
  it is not restored.
- Model config, https://code.claude.com/docs/en/model-config: effort order `CLAUDE_CODE_EFFORT_LEVEL` > level
  picked in session > `--effort` > settings (`modelSettings`/`effortLevel`) > model default (Opus 5.5:
  `medium`); `--model`/`--effort` apply to one session. Permission modes,
  https://code.claude.com/docs/en/permission-modes: Shift+Tab cycle default -> acceptEdits -> plan (seen).

## Not measurable under the rules
- Mid-session model change (`/model`, picker, Option+P) and effort change (`/effort`): forbidden here.
  Docs: `/model` saves the user default unless `s` is pressed in the picker; it fires PreModelSwitch and
  PostModelSwitch (`source` `command`/`picker`); after it, the status line `model.id` follows. `/effort` with
  Enter saves per model under `modelSettings` in user settings, `s` is session-only, and the status line shows
  the new level at once; hooks report "the effort level setting when the hook runs". No hook event exists for
  an effort change or a permission-mode change (ConfigChange covers settings-file edits only).
- Whether model restore on resume works for a non-default model: needs a launch model that differs from the
  user default, which the `--model opus` rule did not allow here.
