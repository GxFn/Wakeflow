# M4: how large a requirement preview result can be before the host stops giving it inline (2026-12-02)

Host: Claude Code 2.1.334, clean environment, own `-L wfm4` tmux server, Design-window launch (cwd `design`,
`--permission-mode auto --effort xhigh --add-dir <workspace>`, plus `--model opus`); plugin `artifactVersion` 1.4.10.
Every call was a preview with no confirmation (`blocked: user-confirmation-missing`); nothing was applied.

## Density of the last completed real-environment Demand (archived 2026-12-02, 6 criteria)
Summary sections in code points (a Python copy of the `decide.ts` parser matched the tool's output exactly):
goal 295, completion definition 1,537, non-goals 537, acceptance criteria 1,013 (6 items), Controller decisions 243 (2),
defaults and assumptions 1,245 (10), testing decision 2,405. Total 7,275; the testing-decision header summary adds 707.
- Per criterion: acceptance criteria 169 cp; testing decision 401 gross, or about 1,416 fixed plus 165 per step.
- At 20 criteria: acceptance criteria about 3,380 cp (the 4,000 cut lands near 23 criteria). The testing decision needs
  4,710 (fixed part plus steps) to 8,020 (gross), so today's cut removes text either way. The other sections stay at 3,857.
  Summary total 11,950 to 15,250 cp (11,230 once the testing decision is cut at 4,000), plus a larger header.

## The four previews (Chinese drafts, 7 summary sections each, no section cut)
| draft | summary sections (cp) | tool result as stored (chars / UTF-8 bytes) | ~tokens (context delta) | inline or file | warning |
|---|---|---|---|---|---|
| A | 8,016 | 9,324 / 24,372 | ~9,060 | inline (the JSON itself) | none |
| B | 11,981 | 13,336 / 35,638 | ~13,060 | inline | none |
| C | 16,038 | 17,454 / 47,112 | ~17,090 | inline | none |
| D | 27,073 (7 x ~3,870) | 28,658 / 77,822 | ~28,330 | inline | none |
- Stored content is one compact canonical JSON string (= `toolUseResult`); `structuredContent` is not stored. Overhead 1,300-1,600 chars.
- Tokens = input-context delta minus the previous output (transcript usage): ~0.98 per stored char; inferred, not counted.
- No persisted-output note and no `tool-results` directory for the session. No warning in the transcript file or in the
  transcript viewer (ctrl+o) for any of the four. The model never read a file. Asked directly, it said the JSON was in
  its context once, as one text block.

## Threshold bound, one copy or two
- Lower bound, measured: inline at 28,658 chars / 77.8 KB / ~28.3k actual tokens. Upper bound: the documented
  50,000-char save-to-file threshold. Not measured: no valid preview under today's cuts gets near it with 7 sections.
- One copy: the stored text is a single copy. If both copies counted against the 50,000-char threshold, D (2 x 28,658 =
  57,316) would have been saved to a file. The token deltas also fit one copy (ASCII `wakeflow_status`: ~0.49 tok/char).
- D's actual token count (~28.3k) is above the documented 25,000-token default and above the 10,000-token warning, yet
  D stayed inline with no warning. Inferred: the host's token check runs on an estimate (chars/4 fits: D ≈ 7.2k),
  not on a real count. A bytes/4 estimate would put D at 19.5k, and that does not fit the missing warning.

## Documentation (https://code.claude.com/docs/en/mcp, "MCP output limits and warnings")
Warning in the transcript viewer above a fixed 10,000 tokens. Default maximum 25,000 tokens, set by
`MAX_MCP_OUTPUT_TOKENS`. Above it, a successful text-only result is saved to the session's `tool-results` directory
and replaced by a message naming the path. Separately, any such result over 50,000 characters is saved to a file
"whatever its token count", and the env variable does not move that line. `_meta["anthropic/maxResultSizeChars"]` in
the tool's `tools/list` entry raises the character threshold for that tool, up to 500,000, and also replaces
`MAX_MCP_OUTPUT_TOKENS` for its text. Error results over ~11,000 chars keep the first and last 5,000. The page says
nothing about `structuredContent`.
Where the capture differs: D passed both documented token lines (on a real count) with no warning and no file. That
points to an estimated token count. The 50,000-char line was not reached.

## Code-reading caveat (not measured)
`summaryOf` takes summary anchors from both requirement.md and landing.md, and duplicates are refused only within one
document. So the 4,000 per-section cut does not bound the total: up to 2 x 12 sections x 4,000 = 96,000 cp. That would
pass 50,000 chars and be saved to a file. Nothing prevents it today; a total cap would.

## Proposed caps
A total cap of 20,000 code points over all summary sections plus the testing-decision header summary. Keep 4,000 per
section, but let the testing decision have 6,000, because the 20-criteria projection needs about 4,700 there. A 20,000 cp
summary gives a result of about 21,900 chars (overhead plus a 256 cp title) and about 21.5k actual tokens.
- Measured: results up to 28,658 chars stayed inline, so this cap sits inside that range.
- Inferred: it is about 56% below the documented 50,000-char threshold, and it stays under 25,000 tokens even if the
  host ever counts tokens exactly or counts both copies' characters (2 x 21.9k ≈ 43.8k < 50k).
- It fits the projected 20-criteria package (11,950 to 15,250 cp). The reference package (7,275 + 707) uses 40% of it.
- If more is ever needed, `anthropic/maxResultSizeChars` on the tool is the documented way to raise the character line.

## Before/after checks
- `~/.claude/settings.json` sha256 unchanged.
- Workspace `git status --short`: 12 → 12 lines (`-uall` 1060 → 1060). Ledger: 1 → 1 (`-uall` 956 → 956).
- The ledger is not its own repository (all untracked in the workspace repo), so content hashes were compared too:
  unchanged for ledger (957 files), `.wakeflow-active` (37) and design (37). Drafts removed. The only writes were two
  runtime observation files under `.wakeflow-local` from the session's hooks. Own tmux server killed; 0 leftovers.
