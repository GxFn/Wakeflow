LAND

E3b second look, the step-2 fixes that change behaviour. Same reviewer (Opus, xhigh). Scratch tree: `4d82e737` + `e3b-v1.patch` + `lanes/e3b-v2-delta.patch` (`e98f7d2c`);
`diff -r` shows it equals `4d82e737` + `lanes/e3b-v2.patch` (`dc560b2b`) in `src/`, `tests/`, `assets/`. Node 26.13.1.

**1. S1.** `window-delivery-facts.ts:55-60`: no accepted outcome and latest `indeterminate` reads null; judgment code
unchanged. One cell moves, on both transports: a scratch script over the shared product swaps every readable
not-landed fact with a claim for null; only `checkout-missing/withdraw-delivery-and-launch` moves, to
`ask-user/checkout-missing-holding-work` (11,520 states on tmux, 11,520 on desktop, 0 on Codex). The rewritten walk
(withdraw test 2: sent, `indeterminate`/`retain`, ask, records-only status unchanged, `tmux-panes []`,
`release-claim-and-launch`, release, relaunch, `replace`, prepare, `accepted`) passes. My old probe now shows status
after the `sent` record as `[window-launch, user, null]`. Breaks on the new rule: M15 ("cannot say" also for prepared,
never sent) is caught by 4 tests (delivery-facts unit, both withdraw walks, holding-work test 1); M17 (row withdraws on
null facts) by 6 (product, new product case, steps product, withdraw walk 2, branch walk, row table). Nothing is asked
that a record could answer: a late landing record, once recorded, gives `accepted`, the same ask and reason, and no
record proves "not landed". Other readers do not move (`deliveredWorkInFlight`, `stalled` and nudges need a landing;
status reads facts only for this row). On desktop a sent delivery now reaches the user before any relaunch, which
closes my S1 double run.

**2. N1.** `window-judgment.ts:279` checks working after the blocking ask, the order `restartByHelper` uses. Compiled
v1 vs v2 over the product: only `cleared/return-to-session(-quietly)` to `wait-for-turn` moves (tmux, claim held,
working; 2,400 states, half with `self` true, which cannot happen because a Controller window holds no work claim).
Way on: no steps; the reference says inspect again; the row returns once idle. Status has no screen, so it keeps the
return route (own frontier, tool null) while inspect waits, and agrees after the turn: the stale row's split since E2a,
not a new disagreement. Break M18 (line removed) is caught only by the new table case
(`window-judgment.test.ts:371-382`); the steps product does not model `window-busy`.

**3. N5.** Holds, by reading. The only caller (`endpoint/service.ts:1104`) runs after an accepted decision. Register
runs `admitCreation` (`endpoint/decide.ts:305`) before the replay disposition (`:311`), and so does replace (`:331`,
`:362`); it refuses `hook-evidence-missing` unless `startedSessions` (`service.ts:795`) holds the handle. `started` is
filled right after `facts.add` of the same start record (`service.ts:585-592`), and `noteSession` fails the load rather
than drop a session (`window-session-facts.ts:175-176`). So `started` ⊆ `latestStart`, and the term was always true.

**4. Text.** True on both transports. Checkout-missing cell (`windows-and-pods.md:123`): withdraw only when no send is
recorded; `sent` keeps the claim; after the close, absent with checkout missing is `absent-not-resumable` on either
transport (`resumable` needs `checkout !== "missing"`). Cleared cell (`:124`): `wait-for-turn` is tmux-only by the
transport fact. Tool bullet (`:112-114`): "inspect the window again". Grep of `src`, `assets`, `tests` for "resolve
it", "no landing record arrived", "writes no records" and "folder is gone": no hits. The fixture comment
(`:405-406`) puts the record-less close on this fixture's observer, which is right.

**5. Shrink.** The only model change: the four `host-effect-indeterminate` holdings pair only with unreadable facts.
I count 43,008 readable not-landed states that are registered, claim-held and have no result imported; 4 × 43,008 =
172,032 = 742,272 − 570,240. `landingOf` can no longer produce those states. The rule that used them (recording the
withdraw on an indeterminate delivery) is the one removed, and `EXPECTED_FAILURES` stays empty. `delivery-prepared`
holdings, "record arrived, not recorded" among them, still pair with readable facts, so `sent` → `accepted` → ask is
still checked. No dimension a rule needs was dropped.

**6. Elsewhere.** One runner at a time. My review's files plus the delta's tests and my probe: 230/230. The other
tests reaching the three modules or the reference (artifacts text except the two plugin-bytes checks, status, inspect,
usage inventory, round-check, helper-join load): 139/139. `tsc -b`, `check:architecture` (1,279 modules) and
`refusals:check` exit 0; Biome lint and format clean. Withdraw walk 2 takes about 21 s, steps product 1.7 s: within
their levels.

Optional nits: (a) `checkout-missing-delivery.fixture.ts:296,309`: `recordOutcome`'s `resolution` parameter has no caller left.
(b) `windows-and-pods.md:123`: `sent` comes back `accepted`, not `indeterminate`, when the landing record is in; the bullet covers it.
(c) Comments still say "没落地" for the withdraw (`wakeflow-window-judgment.ts:23`, `claude-code-window-steps.ts:26,91`, `observation/decide.ts:264`).

**Could not check:** no live host, so no desktop public-tool walk (ask, archive, release, relaunch; never-sent withdraw);
records after a removed checkout remain a live-round row. No artifact rebuild, smoke or scenario chain; the two plugin-bytes tests not run.
