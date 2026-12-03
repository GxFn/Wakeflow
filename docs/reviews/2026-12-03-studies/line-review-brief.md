# Line review — shared brief

You review ONE line of Wakeflow end to end: a feature or a flow, across its code, the text that ships to the agent
windows for it, and its behaviour as tests and records show it. Earlier reviews went batch by batch or layer by layer;
nobody has read each line from its first step to its last. Your prompt names your line, where to start, and your
output file.

## Hard rules
- READ-ONLY. Your cwd is the Wakeflow development worktree (branch `dev/1.4.11`). Change no file in the repository; run
  no npm, build or test command (another agent is working in this tree); start no host session; git commands go alone
  on their own line and must not write. Review the COMMITTED state: run `git status --short` once, and for any file it
  lists read the committed version with `git show HEAD:<path>`.
- Never read, touch or copy anything named the owner's formal workspaces.
- Write only your output file. Small throwaway scripts may live beside it. No local absolute paths, session or other
  identifiers, or personal details in what you write about the product (paths inside the repository are fine).
- Search the web only if your prompt asks for it, and never put this project's name or its owner into a query.

## What Wakeflow is
A plugin for two agent hosts (Claude Code, with a tmux transport and a desktop-session transport; and Codex) that
coordinates several agent windows on one piece of work. A Design window turns a conversation with the user into a
requirement package the user confirms. A Controller window claims it into a Demand, plans target tasks, prepares
deliveries to product windows (and a Test window), inspects the results they import, records review decisions with
evidence, and completes and archives the Demand. State lives in files: a ledger (requirements, archives), an active
Demand root (an event stream per Demand), window bindings, hook observation records written by host hooks, helper
observation files, usage records. Every tool result carries `next`: the one open step and its owner. Text for the
windows is generated from `assets/agent-text/` (skills, references, commands, READMEs) with host values from
`src/hosts/<host>/<host>-agent-text-profile.ts`.

## Where things are
- Code: `src/` in layers `foundation` → `contracts` → `kernel` → `configuration` → `governance` → `workspace` →
  `application` → `capabilities` / `hosts` → `entrypoints` (tables in `tooling/architecture/layer-map.cjs`). Public
  tools are under `src/capabilities/<slice>/` (`tool.ts`, `service.ts`, `decide.ts`); request and result schemas under
  `src/contracts/schemas/`; helper scripts under `src/hosts/claude-code/assets/`.
- Text: `assets/agent-text/` and the two profile files. Refusal reasons with guidance:
  `assets/agent-text/skills/wakeflow-controller/references/refusals.md` (generated).
- Tests: `tests/` mirrors `src/`; the end-to-end scenario chain and `docs/references/scenario-acceptance.md`.
- Docs worth reading for any line: `docs/references/local-data-map.md` (data, writers, readers),
  `docs/references/backbone-and-measurements.md` (the backbone and what is measured), `docs/references/open-items.md`
  (the register of known problems, by letter and number), `docs/standards/review-checklist.md` (kinds of mistakes
  made before), `docs/progress/consolidation-gate-log.md` (search it for your line's key words: what live rounds found).

## Method
1. **Map the line.** Every step in order: who acts (user, Controller, Design, product window, Test, a helper, a hook),
   with which tool or command; what is checked and which refusal reasons can come back; what is written; what `next`
   names afterwards and for whom; and which shipped sentences tell that actor to do that step (`file:line`). A table.
2. **Walk the unhappy paths**: each refusal, a crash between two writes, an idempotent replay, a second caller at the
   same time, a server or helper of the previous version, the other host, the other transport.
3. **Compare pairwise**: code against text; code against tests (what no test reaches; tests that build state by hand
   that the real writer never produces — a defect of exactly that kind was just found in this version); text against
   what a window can actually do with the tools and files it has.
4. **Check the register**: for each thing you find, is it already registered (cite the id)? Mark the rest NEW.

## Findings — one class each
DEFECT (wrong behaviour; give the sequence) · DEAD END (a state with no way out, or no owner) · CONTRADICTION (text
against code; both places) · GAP (untested, unrecorded, or undocumented) · ASYMMETRY (one host or transport only) ·
SIMPLIFY (code or text that could go, and what makes it unnecessary) · LIVE (only a real host can answer; say what to
do and what to look at).
Every finding: `path:line`, a concrete sequence or quotation, whether you READ it or INFER it, and the smallest
correction. No style remarks. Do not pad: a line that is sound gets a short "verified sound" list instead.

## Output
English, at most 240 lines, to the file your prompt names: the step table; findings by class, most severe first; the
"verified sound" list; three things you would look at first on a real host.

Hand back in under 120 words: counts per class and the three most severe findings in one line each.
