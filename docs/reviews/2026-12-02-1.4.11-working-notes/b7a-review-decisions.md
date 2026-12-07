# Batch B7a: the maintainer's decisions on the independent review (2026-12-05)

The review is `b7a-review.md` in this directory (4 MUST-FIX, 5 SHOULD-FIX, 7 NIT). Every item is decided here; apply
all of it in one pass, then rerun EVERY check of the first round (the brief's verify steps 1 to 6), not only the ones
the fixes seem to touch.

## MUST-FIX
- **M1 accepted, smallest fix.** Binding files are retired only by detach-repository (`repositoryId !== null`).
  detach-workspace leaves `.wakeflow-local` untouched, as ADR-0024 and its `leftBehind` say, and its re-enable path keeps
  working with the bindings in place. Add to one of the detach-workspace tests the assertion that the binding files
  are still there afterwards. J6 says so in one clause.
- **M2 accepted.** Every place the review lists says what is true now: the Controller's window has the whole helper
  pre-approved, product and test windows only their callback subcommand, the Design window none; the helper accepts
  only the flags the launch instruction carries (an allow-list), not "everything except a deny-list". One clause per
  place, replacing the false words; no new paragraph. README pairs (English and zh-Hans) stay identical in content.
- **M3 accepted** with the review's wording (a session end alone never releases the claim there; a window observed
  absent does, and so does a claim older than two hours whose window is not observed alive; an orphan claim is
  released on every transport). Check the same sentence in the windows reference if item 3 put one there.
- **M4 accepted: fix the test, not the register.** The status test's clear (session-end and session-start) goes
  through the real hook observer (`tests/support/claude-hook-observer.ts`), as the endpoint tests do. G20 then says
  what is true.

## SHOULD-FIX
- **S1 and S5 accepted, as one simpler rule.** The guard no longer enumerates "window-managing" subcommands. A caller
  that is known to be a non-Controller window may run only that transport's callback subcommand (`deliver` on tmux,
  `landing` on desktop); every other subcommand is refused `caller-not-controller`. "Known to be a non-Controller
  window" means: its session is the bound session of a non-Controller window, OR it is a cleared successor of such a
  session (use the helpers' existing `clearedSuccessorOf` walk from each non-Controller bound session). Everything
  else passes as before: the Controller's bound session and its cleared successors, a session bound to nothing and
  descended from nothing (the setup session), a missing variable. This closes `trust` and `nudge` (S5) and the cleared
  half (S1) by construction. Verify first that no skill of a product, test or Design window runs any other helper
  subcommand; if one does, stop and report it instead of allowing it silently.
  Tests on both helpers: bound product window refused for `launch`, `nudge` and one read-only subcommand, allowed for
  its callback; a cleared successor of a product window refused (records through the real observer); the Controller's
  cleared successor allowed; an unbound session allowed.
  F12 states plainly what this layer is: it stops a window's own session from doing the Controller's work by mistake
  or by following injected text; it is not a boundary against a process that sets the variable itself - the host's
  permission rules are that layer. An in-session `/resume` in a product window is not covered (no host fact yet) and
  is named in F12 as a live-round check.
- **S2 accepted.** One inspect case per side for item 1 (tmux `return-to-session`; desktop `ask-user` with
  `stale-holding-work`), the landing written through the observer and the claim taken through the delivery tools.
- **S3 accepted as text plus register.** Make the two texts agree: on desktop the Controller restarts no window
  itself; a window whose server is outdated reports the refusal, and it gets the installed plugin when the user
  archives and restores that window's session. The Design skill's sentence must not promise a restart the transport
  does not do (say the window "is running an outdated plugin; report it and stop" and leave the how to the
  Controller's text). Register, under H26, what stays open with its slot: a stale Design window on desktop has no
  route in `status`/`next` (1.4.12, the windows batch); Codex's resume text refreshes windows that verify calls stale,
  which Codex never reports, so `stale-holding-work` is unreachable there (the Codex round).
- **S4 accepted.** A committed test ties the two flag allow-lists to the renderer: every flag the launch-instruction
  renderer can emit, for every role, transport and path (first launch, resume, in-place restart, undo-clear, carried
  permission mode and effort, a pod window, the Test window, with and without extra directories), is on that
  transport's allow-list, and the allow-list holds nothing the renderer cannot emit. Export the lists or assert from
  the renderer side, whichever reads the real values.

## NIT
- **N1, N2, N3, N4 accepted** as written (N3 inside the 470-line budget: replace words, do not add a paragraph; N4: the
  pod Controller advances its own pod's Demand unless the user named another one).
- **N5 accepted where a code value exists.** A pin that can check the sentence names a value the code really has (a
  reason, a refusal code, a subcommand name, a flag) does so by importing that value; the others stay substrings.
- **N6 is not part of this fix**: the review's list of what only a real host can confirm goes to the round files in
  the next batch (the maintainer hands it on). Leave the register prose as it is.
- **N7 accepted with a bound.** Build the stuck state as the detach test does and read what `status` returns. If its
  `next` (or the guidance of the refusal a Controller meets first) can name the reconcile in about fifteen lines or
  fewer, do it, with a test; if it needs more, register it under J6 for 1.4.12 and say what you found.

## Departures
All accepted as the review says, except "an unbound caller passes", which is replaced by the rule under S1.

## Hand-back (under 300 words; save the same text as `b7a-fix-handback.md`)
Per item M1-M4, S1-S5, N1-N7: done / done differently (how, why) / registered (where). Each check of the first round
with its counts and the new Claude Code manifest digest (first 12 hex). Anything the fixes changed that was not asked
for. Do not commit.
