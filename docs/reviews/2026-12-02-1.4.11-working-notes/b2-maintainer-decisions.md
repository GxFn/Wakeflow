# B2: the maintainer's decisions on the design note (2026-12-02)

These amend `b2-design-note.md`. Where they differ from the note, these win.

## On the note's three open points

1. **The baseline of the comparison — decided per value, not one rule for both.**
   - **Permission mode: no "was it the user's choice" inference at all.** At a relaunch the mode is the tighter of
     (the last mode observed on the session's records along the clear chain, the currently configured mode), by the
     plan's table; `plan`, `dontAsk` and unknown values are not carried (configured value, with the notice); nothing
     observed means the configured value. Reasons: (a) Wakeflow passes a permission mode only at a launch or
     relaunch, the host restores it on every resume, so a configured mode already reaches an existing window only
     at a relaunch; (b) every way the inference can be wrong for this value ends looser than what the user had
     (for example relaunch with a carried manual mode, then a clear and an adoption, then a relaunch: the note's
     row 4 falls back to the configuration and the manual mode is lost — the very failure this batch exists to
     fix), while "the tighter of the two" cannot be wrong in that direction; (c) it removes the segment machinery
     for this value. Cost, stated in text and register: after the user loosens the configured mode, a relaunched
     window keeps its older, tighter mode until the user changes it in that window; a new window gets the new
     configuration.
   - **Effort: the process-segment rule of the note's section 2.2 stays** (effort is not a permission; Wakeflow
     passes it at every segment start, so "the most recent change of the value happened inside a segment" is what
     a user's change means, and a configuration change must keep reaching windows nobody changed). Row 4 (the
     chain reaches a predecessor's launch segment) stays "not the user's": the cost is a carried effort choice
     lost on the path relaunch, clear, adoption, relaunch — quality or cost only.
   - Direction for 1.4.12, to register: Wakeflow records what it launched a session with (and which values it
     carried), so its own echo is told from the user's change by a record instead of by inference.
2. **`launchValues` is reported in the inspect result only.** Agreed.
3. **Desktop model after takeover**: measured in the desktop round; any step for it is 1.4.12. Agreed.

## Also decided
- PostModelSwitch is not recorded in 1.4.11. The reader tolerance for unknown event names ships now, the record
  and carrying the model in 1.4.12. Agreed as the note proposes.
- With the permission-mode rule above, the result's `source` values for that name are: `configured` (nothing
  observed, or observed equals configured), `session` (observed is tighter and was used), `tightened` (observed is
  looser, the configured value was used), `not-kept` (`plan`, `dontAsk`, unknown), `transport` (desktop:
  configured `bypassPermissions` set as `auto`).
- The owner agreed (2026-12-02) to the one place this departs from the ruled wording: a loosened configuration
  does not loosen an existing window at a relaunch.

# After the adversarial review of the note (`b2-design-critique.md`) — second set of decisions

Item names (B1, S2, M3 …) are that review's. These win over the note and over the first set above where they differ.

## What Wakeflow carried is written into the binding's open values map (B1, B2)
- The ruling "the binding is not extended" was made because the binding's `launch` object is closed and the store
  reads all bindings or none. `launch.values` is an OPEN map (at most 16 names; read at
  `src/contracts/schemas/workspace/window-host-binding.schema.json:84-99`), and drift is decided by `executionDigest`
  alone (`src/capabilities/observation/service.ts:1134`). So: at `register` and `replace` the server resolves the
  values as inspect does and, for each of permission mode and effort whose USED value differs from the configured
  one at that moment, writes it under a new name in `launch.values` (`sessionPermissionMode`, `sessionEffort`); a
  name is absent when the used value is the configured one. `executionDigest` stays over the configured values
  only, and `launchValueChanges` ignores the two names. A 1.4.10 server reads such a binding unchanged.
- **Permission mode at a relaunch**: the tighter of (the last mode on the chain's records; when the chain has none,
  the binding's `sessionPermissionMode`; when neither, nothing) and the configured mode, by the table.
- **Effort** — the table of the note's section 2.2 is replaced by three steps: (1) if the most recent change of the
  value on the chain's records happened inside a process segment, the user's value is the latest one; (2) otherwise
  the binding's `sessionEffort`, when present, is the user's value (it was carried at the last register or replace);
  (3) otherwise it is not the user's: the current configuration. No comparison of a segment's first value with the
  binding's configured values, no special row for aged records (an aged choice with no carried name falls to the
  configuration; state it as a limit).
- A hand-edited launch argument before registration is therefore NOT a user's choice (nothing in the records or
  the binding says so). The live tmux rows that used that stand-in go; see "Live rows".

## Every value that is not the configured one is named (B3)
- At a relaunch the Controller names every value whose used value differs from the configured one, whatever its
  source (`session`, `tightened`, `not-kept`, `transport`), in one sentence with the way back: change it in that
  window, and one turn there makes it count.
- The passages that promise the configured value reaches every window are rewritten with their pinned test
  (`references/workspace-maintenance.md` around 129–137, README Q4, `tests/artifacts/agent-text-live-guidance.test.ts`
  around 538–561), and the profile text that tells a user whose host cannot run `auto` to configure another mode
  says that existing windows keep their tighter mode until changed in the window.
- Register: the stickiness of a mode nobody chose (a declined approval card on desktop, a host fallback, a forged
  record), beside the owner's accepted cost.

## Desktop (S2)
- The permission-mode step carries its value (replacing the literal `auto`), never `bypassPermissions`.
- No effort step in 1.4.11. Whether `--effort` survives the takeover is not measured, and setting effort on a
  session the Controller did not start asks the user each time. Desktop effort stays as today (the launch flag);
  register the gap in section X with 1.4.12 as the restoring version and the desktop round as its measurement.
  `set_session_effort`, the `effort` need and the step for it are NOT added.

## Cut or changed
- Status keeps its own per-session scan in this batch (M2); do not switch it to `valuesOf`. Register the duplicate
  for 1.4.12.
- One function resolves the launch values, with the observed input optional (M3). Precedence for the reported
  source (M4): the table first; `transport` only when the table's result would be `bypassPermissions` on desktop.
- The unknown-event tolerance ships as the note says, plus the naming rule (S3): no event name may contain a known
  event name as a hyphen-delimited run, pinned by a test over the kernel's event list, because the published
  helpers pick files by the substring `-<event>-`.
- Shared text that mentions the reported values is worded host-neutrally or moved into a profile value, since the
  Codex artifact renders the same file with no such values (S4). All text places of the review's S4 are in scope.

## Limits to write into the text and the register (S1, S5, M5–M7)
- A change made after the last recorded turn is not seen; turns in a cleared successor before its adoption are not
  recorded, so a mode tightened there can be missed (the result can then be looser than what the user last had,
  never looser than configured). Correct the plan's wording "偏向紧的一侧" accordingly.
- A forged in-segment Stop record can set the effort of every restart of that window for the retention period.
- A turn cut by Escape writes no Stop. The comment at `tmux.mjs:964-966` stays wrong until a helper rebuild.
- For 1.4.12: record each segment's start values at the source (the status line's effort, or the launch arguments
  read at SessionStart), which would replace the segment inference.

## Tests and live rows (S6)
- Add vectors for: the second relaunch with no turn between (B1), the first restart after the update from 1.4.10
  with no `effort` on older records and a configuration change (B2), a mode tightened in a cleared successor before
  adoption (S1, pinned as the stated limit), a declined card or host fallback with its sentence (B3), the naming
  rule (S3), a 1.4.10-style binding without the new names, and drift unaffected by the new names.
- Live, tmux: the failed row as planned, then a SECOND rebuild and relaunch with no turn between (manual still
  there); a configuration looser than the session's mode (told); `plan` not kept (told); a window nobody changed
  follows two effort configuration changes across two in-place restarts. The user's in-session effort change cannot
  be produced in a test session: it is verified with the user present, and is unverified on tmux until then.

## Size
About 900–1,000 lines with tests.
