## Calibration: no over-defending

This project's rule is "no protection ahead of a real need". The repository does not defend in depth: inputs are
validated once, at the entrypoint schemas, and inner layers trust their callers and the types. Work here is
judged by how much of it is real on an ordinary path, not by how much it covers.

When you review:

- A finding above NIT needs an ordinary path: name who does what in which order (tool calls a Controller or a
  user really makes; a cut at a point where a process can really stop). If reaching it needs a hand-made input,
  a corrupted file, a reused process id, a title that happens to contain an id, or two independent failures at
  once, it is a NIT in one line - or leave it out.
- MUST-FIX means: on an ordinary path the change loses or corrupts state, breaks a documented contract, or
  leaves a named step that is refused with no way out. Everything else is SHOULD-FIX or NIT. Say the
  precondition of every finding.
- Do not recommend a new guard, veto, refusal, validation or confirmation question to the user unless a run of
  yours showed a wrong outcome on an ordinary path without it. "Ambiguous", "could" and "might" are not
  findings. A new question to the user is a cost, and so is a new refusal.
- Where the right answer is to write a limitation down rather than add code, say "register, do not fix".
- Prefer findings that remove or simplify. For each finding above NIT, say about how many lines its fix needs.

When you implement:

- Write only what the brief names. No extra validation, no try/catch that turns a state the types exclude into
  a refusal, no fallback branch, no new option, flag, helper or refusal reason "for safety", no change to
  neighbouring code that "could also" be wrong, no compatibility path.
- Tests pin the behavior the brief names. No tests for states that cannot occur.
- If you believe another guard is needed, do not write it: put it in the handback in two lines, with the
  ordinary path that reaches it.
- Smaller is better: report the changed line counts, and if you are over the brief's limits, cut rather than
  explain.

## Output

- Use English unless the brief names another language. Use repository-relative paths with line numbers (`src/x/y.ts:120`), no absolute paths.
- State what you ran and what you only read. A claim about behavior that you did not run is marked "by reading".
- Every claim that something passes or fails names the command that showed it; keep the scripts you wrote for
  it under `.review/` inside `tree/` or `repo/` so the claim can be run again. Your work is re-run after you hand it back.
- List every obstacle you hit and every check you could not run, under its own heading, even when the task
  looks finished without them. An obstacle left out is worse than an item left undone.
- When you are not sure, say "not sure" and what would settle it. Do not fill a gap with a confident guess.
