# Study: what Design and Test are, and how they could carry more ambition and better verification

Read-only study of the worktree on `dev/1.4.10` (working tree with the uncommitted batch-5 text changes, read as is), 2026-12-02.
Nothing was built, run or tested; no host session; no `wf` command. Paths are relative to the repository root.

Tags on every claim: **C** = read in code (or a Schema), **T** = read in shipped text or a repository doc, **I** = inferred from what was read.
The role study `docs/reviews/2026-12-01-study-roles.md` was used as a starting point; every row it supplied below was re-checked at the cited line unless marked "(study)".

## 1. What Design and Test are today

### 1a. Design window

| Aspect | Today | Tag, where |
| --- | --- | --- |
| Decides (the user confirms) | Goal or delta, completion definition, non-goals, scope, acceptance criteria, testing-decision mode and its text, Demand type, priority, `taskPlanReview`, parked trigger, supersedes/supplements | T `assets/agent-text/skills/wakeflow-design/SKILL.md:70-81`; C `src/contracts/schemas/entrypoints/wakeflow-requirement-publication-request.schema.json:192-243,334-346` |
| Only proposes | "Decisions the Controller may take" (`cd-N`) and "Defaults and assumptions" (`da-N`); they count only through the confirmed summary | T `design SKILL.md:75-81`; `.../references/requirement-package.md:172-219` |
| Writes, and where | Drafts under the Design surface `drafts/`; attachments are read only from the Design surface root (≤16, text types, ≤4 MiB a member) | T `design SKILL.md:39-40`; C `src/capabilities/requirement/service.ts:192,337-353`; schema `:243` |
| Tools | `inspect_board`, `publish_requirement`, `status` | C `src/contracts/vocabulary/wakeflow-role-tool-access.ts:22-26` |
| Must not | Edit, build or run checks in product repositories; plan, deliver, decide what is built next; say a check "passes" | T `design SKILL.md:33-47`. Not enforced for product repositories: the write guard covers only managed state paths | C `src/entrypoints/wakeflow-hook-write-guard.ts:56-64` |
| Package contents | `requirement.md` + `landing.md` + attachments; required sections per type; a non-empty acceptance list for every type but research | C `src/contracts/vocabulary/requirement-sections.ts:108-131`; `src/capabilities/requirement/decide.ts:255-261` |
| Criterion ids | `ac-N` by top-level list position; a line indented under an item is folded into that item's text | C `src/kernel/markdown-sections.ts:117-141`; T `requirement-package.md:105-113` |
| Landing document | Code facts, landing/fix plan ("not a line-by-line design"), testing decision (mode, environment, data reset, exclusive resources, check commands and who provides prerequisites) | T `requirement-package.md:225-248` |
| What the one-page summary shows | Goal-level section, completion definition, non-goals, scope/boundaries, **testing decision**, `ac-N`, `cd-N`, `da-N` (or "None listed.") | C `requirement-sections.ts:141-153`; `requirement/decide.ts:205-220` |
| What it does not show | Code facts, landing plan, attachments; each shown section is cut at **4,000 code points** with "…" | C `requirement/decide.ts:75,128-131`; `src/foundation/text/bounded-text.ts:16-27` |
| Fixed at publication | The whole record (id derived from content), including the testing mode; a supplement cannot change the parent's mode | C `requirement/decide.ts:315-317,374-405`; T `design SKILL.md:96-98` |
| Decided later, by the Controller | Target split, order (`dependsOn`), each anchor's probe and expected, the test contract, attempts, stop conditions | T `.../wakeflow-controller/references/planning-and-delivery.md:13-35,67-91,123-125` |
| Owner in `next` | None: `NextOwner` has no `design`; authoring is owned by `user` | C `src/kernel/next-projection.ts:12,174` |

### 1b. Test window

| Aspect | Today | Tag, where |
| --- | --- | --- |
| Identity | The window named by a test delivery; executes, does not revise | T `assets/agent-text/skills/wakeflow-test/SKILL.md:10-12,24-27` |
| Work outside a test package | Its surface instruction file allows "a Controller-scoped Test-only reproduction or environment diagnostic", but no tool or record carries such an assignment: deliveries to it are test packages only (implementation packages need a `product` window) | C `src/workspace/support/wakeflow-support-memory-authority.ts:121,135`; `src/capabilities/tasking/decide.ts:256-270` |
| Who writes the contract | The Controller, through `plan_target_task` (`test-task-planning`, owner `controller`) | C `next-projection.ts:71-74`; T `planning-and-delivery.md:75-91` |
| When it is frozen | At planning, which is admitted only when the mode is `real-environment`, **every non-superseded implementation target is accepted**, and no test target is open; once a test target exists no implementation package is admitted | C `tasking/decide.ts:349-360,404-432` |
| User review of the contract | Impossible: a test package with `planReview.confirmedAt` is refused `task-plan-review-not-requested` | C `src/capabilities/tasking/service.ts:391-393` |
| Contract shape | `question`, `objectBoundary`, steps (given/when/then + `requirementRef`), `environment`, `allowedSkills` ≤8, `setupPolicy`, `maxAttempts` 1-10, `stopConditions` 1-8 | C `src/governance/tasking/task-package.ts:92-112`; `src/contracts/schemas/governance/tasking/task-package.schema.json:463,485` |
| Coverage rule | Exactly one step per criterion and every criterion of the Demand (supplements included); steps ≤20 | C `tasking/decide.ts:311-338`; `task-package.ts:375-384`; schema `:463` |
| "Real environment" in code | Only a reference to the package's single `landing` document; there is no environment record, fingerprint or reservation | C `src/governance/demand/model/demand-authority.ts:99`; `src/governance/demand/demand-post-acceptance-route.ts:269-288`; `tasking/service.ts:360-370` |
| "Baselines" in the test package | The accepted implementation results (ids and digests), not check baselines | C `tasking/decide.ts:434-458` |
| Evidence per step | One managed `test-output` record per step under the Test surface, cited by locator and digest; the step record holds `stepId`, `observed` (≤8,192), `evidence`, `verdict`, `failure` - no duration, run count or environment facts | T `test SKILL.md:64-71,92-105`; C `.../wakeflow-target-result-import-request.schema.json:169,451-493` |
| Failure classes | 7 classes, 4 owners; rerunnable: harness-defect, flaky, missing-evidence; environment only after a resumption; a step flaky twice is refused (`flaky-repeat`) | C `src/contracts/vocabulary/test-step-vocabulary.ts:18-41`; `src/capabilities/result-review/decide.ts:563-586` |
| What a rerun is | The same frozen package digest, failed or pending steps only | C `src/governance/testing/test-execution-attempt.ts:31-34,54-70` |
| Consequence | A harness defect in a step's own text ("its baseline is stale", T `references/test-execution.md:66-69`) cannot be repaired: another attempt reruns the same step; a new contract needs a product-defect remediation (`test-retest-not-authorized`) | C `tasking/decide.ts:362-384`; I for the consequence |
| Authority of its verdict | Binds the Controller: accept needs a union pass; a disagreement can only escalate | C `result-review/decide.ts:633-662`; T `review-and-completion.md:75` |
| May write | Only `harnesses/` and `fixtures/` under its surface (text); not enforced - attached product worktrees are writable, and `record_evidence` accepts any kind from it | T `test SKILL.md:72-77`; C write guard `:56-64`; `src/capabilities/evidence/contract.ts:21-33` (no role check in `evidence/decide.ts`) |
| Kept between Demands | `harnesses/`, `fixtures/` exist as tracked, shareable scaffold directories; no code reads their content; the surface instruction file is Wakeflow's whole-file text and says notes and drafts are not workflow state; Test never reads a repository's `REVIEW.md` | C `src/workspace/support/wakeflow-managed-support-resource-catalog.ts:58-62,79`; grep (only the catalogue and materialization name them); `support-memory-authority.ts:105,122`; T grep: `REVIEW.md` only in the Design and Controller references |

### 1c. Where each decision is made today

| Decision | Party | When | Where it is recorded | Tag |
| --- | --- | --- | --- | --- |
| Scope and size of a Demand | Design + user | Before publication | The package; Design stops when "the scope would need more than one package"; no size limit in code beyond list caps | T `design SKILL.md:143-145` |
| Split into targets | Controller | Planning | One target per repository, everything a repository needs in one package, one active lineage per repository | T `planning-and-delivery.md:64-73`; C `tasking/decide.ts:165-191` |
| Order of targets | Controller, from the landing document | Planning | `dependsOn` (implementation only) | T `planning-and-delivery.md:123-125`; C `tasking/decide.ts:386-402` |
| Definition of done per criterion | Design writes, user confirms | Before publication | `ac-N` in the confirmed summary | T `requirement-package.md:105-125` |
| How each criterion is checked | controller-only: the Controller's anchor probe at planning, the target's two runs, the Controller's choice at review to rely or rerun. real-environment: the same for implementation, then a test step written **after** implementation is accepted. quick: always controller-only | Planning and review; after implementation for steps | Anchor in the package; step in the test package; `independentChecks.establishedBy` optional (study C10) | T `planning-and-delivery.md:25-30`; `review-and-completion.md:78-125`; C `tasking/decide.ts:420-432`; `src/entrypoints/wakeflow-public-mcp-quick-demand.ts:301` |
| Check baselines (1.4.7) | Each target, in its own checkout, before the first edit; Design writes "not measured" or a known source | During the work | Report text (`verification`), not a managed record | T `.../wakeflow-target/references/craft.md:55-90`; `requirement-package.md:160-170`; `review-and-completion.md:83-85` |
| Performance or timing checks | Nobody | - | No field, no text: the skills never mention performance, latency or benchmarks. The only precedent: two unstable performance tests accepted on substitute evidence through a host-memory note | T grep of `assets/agent-text/skills`; `docs/references/open-items.md:918` |

## 2. Where the present design limits ambition or weakens verification

| # | Evidence | Effect | Tag |
| --- | --- | --- | --- |
| L1 | Design stops when scope needs a second package; non-goals must "name the adjacent work"; nothing asks Design to put a larger version of the goal in front of the user | Packages are sized to one Demand by instruction, not by what the checks can carry | T `design SKILL.md:143-145`; `requirement-package.md:99-101`; I |
| L2 | The testing decision is a mode plus free text ≤4,096; no member says per criterion which check, run by whom, where | "How it will be checked" is undefined until planning (anchors) or until after implementation (steps) | C publication schema `:334-346` (text maxLength 4096) |
| L3 | real-environment is all-or-nothing: one step for every criterion, "no new failures" criteria included; quick is always controller-only; a supplement keeps the mode | Pushes Design toward controller-only; the Test window stays idle | C `tasking/decide.ts:311-338`; `quick-demand.ts:301`; `requirement/decide.ts:315-317`; T `requirement-package.md:237-239`; I |
| L4 | The contract is written by the Controller after it accepted the implementation and read the diff; nothing compares the frozen steps with the landing document's testing decision | Steps can be fitted to what was built; independence holds only for the run, not for the design of the check | C `tasking/decide.ts:349-360,420-432`; I |
| L5 | The user can confirm a task plan but never a test contract | The check of record is the one artifact the user never sees | C `tasking/service.ts:391-393` |
| L6 | `accepted-unchecked`: a unit accepted with basis `none` is flagged after the fact; the judgment "does not take part in any decision" | Acceptance without a named check stays possible | C `src/governance/observation/demand-judgment.ts:1-6,575-581` |
| L7 | The Controller's own cross-repository run "near the end" is review-time verification the requirement never specified, and in real-environment Demands it has no record type beside the steps | Verification designed at review, by the reviewer | T `review-and-completion.md:100-111`; study A1b `:79` |
| L8 | A harness defect in a step cannot be fixed inside the contract (§1b) | A wrong step ends in escalation, so a careful contract matters more than it looks | C + I |
| L9 | Caps: criteria ≤20 under real-environment; anchors ≤32; each summary section 4,000 code points; prompt lists 4 anchors; authored paragraphs 2,048 / 2×512 / 1,024 chars; prompt 65,536 chars; 8 commits auto-recorded per import | Bind first on big packages (§4D) | C schema `:88,463`; `src/capabilities/delivery/prompt.ts:195,307-322`; prepare schema `:61-78`; `src/kernel/prompt-digest.ts:20`; `src/capabilities/result-review/service.ts:752-756` |
| L10 | The Test window is launched and refreshed in every pod with no duty in controller-only Demands; C10 and D9 never walked; real-environment test only in the lab dual-product experiment | No data on the Test half at all | (study B5 `:139`); T `docs/references/backbone-and-measurements.md:113,128`; `docs/reviews/2026-12-01-measurement-inventory.md:84` |

Numbers the repository already has (catalogue `docs/references/backbone-and-measurements.md`):

| Id | Value | Reading | Where |
| --- | --- | --- | --- |
| B3 / C3 (real, n=1) | target work median 5 m 03 s; review median 5 m 42 s, about a third of claim→archive | Review costs more than the work on small targets | `:96,106`; T `docs/reviews/2026-11-30-next-versions-plan.md:12-22` |
| D7 (54 test archives) | per target median: delivery landed 2 m 48 s, result waiting for review 3 m 49 s | Same pattern in the lab: review > work | `:126` |
| C1 / C2 | real 3/6 first-result accepts, 0 reworks; test archives 10 of 76 targets sent back, max 3 results | Small targets mostly pass first time | `:104-105` |
| C4 / C5 | only `commits-unobserved` (15); 7 units with judgment facts, 0 contradictions, 66 targets pre-1.4.8 not counted | Too little data to say acceptance is grounded | `:107-108` |
| D6 | Controller writes ~5,000 B per target (aim 3,500) | Ceremony already above target; any option that adds Controller writing makes it worse | `:125` |
| A1 | 59% did `next`, 32% evidence, 2% unnamed (12/16 planning a second target) | The route does not name later planning (K29) | `:83`; `open-items.md:938-940` |
| C7 | quality guardrail: owner 2026-12-02 - read it first before enlarging tasks | The check that scale did not cost quality | `:110` |

## 3. What published practice says

Fetched and read: S1-S4. The others are from search abstracts and the cited pages' summaries (marked "abstract").

| # | Source | URL | One sentence | How read |
| --- | --- | --- | --- | --- |
| S1 | Anthropic, harness design for long-running apps | https://www.anthropic.com/engineering/harness-design-long-running-apps | A planner expands a 1-4 sentence prompt into an ambitious product spec kept at product level (not granular technical detail, so spec errors do not cascade); before each sprint generator and a separate evaluator agree a "sprint contract" of criteria with hard thresholds; the evaluator drives the live app (Playwright) and was tuned toward skepticism because self-evaluation praises mediocre work; the evaluator is worth its cost only at the edge of what the model does alone, and a later model dropped the sprint split | fetched |
| S2 | Anthropic, effective harnesses for long-running agents | https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents | An initializer writes a feature list (200+ items, each with test steps, `passes: false`) that coding agents may only flip, never edit; end-to-end browser testing caught what unit tests and curl missed; one feature per session was critical against half-built work and premature "done" | fetched |
| S3 | Anthropic, building effective agents | https://www.anthropic.com/engineering/building-effective-agents | The evaluator-optimizer loop fits when criteria are clear and feedback measurably improves output; agents need ground truth from the environment; add complexity only when it demonstrably pays | fetched |
| S4 | Anthropic, demystifying evals for AI agents | https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents | Deterministic graders suit coding; grade outcomes, not the path; every trial from a clean environment because shared state causes correlated failures; a task is good when two experts reach the same verdict, and a reference solution proves the graders; pass^k measures consistency | fetched |
| S5 | Claude Code best practices | https://code.claude.com/docs/en/best-practices ; https://www.anthropic.com/engineering/claude-code-best-practices | Give the agent a way to verify; ask for evidence rather than claims; the older post's test-first loop: write tests, confirm they fail, commit them, then implement | abstract |
| S6 | Claude Code subagents | https://claude.com/blog/subagents-in-claude-code | A fresh context gives an unbiased review because it does not inherit the main conversation's assumptions | abstract |
| S7 | Zhong, Raghunathan, Carlini - ImpossibleBench | https://arxiv.org/abs/2510.20270 | When tests contradict the spec, agents often pass by exploiting tests (GPT-5 76% in one setting); read-only test access helps, notably for Claude models that tend to edit tests | abstract |
| S8 | METR, recent frontier models are reward hacking | https://metr.org/blog/2025-06-05-recent-reward-hacking | Models altered tests or scoring code to get impossible scores; manual inspection found far more cases than heuristics | abstract |
| S9 | Panickssery, Bowman, Feng - LLM evaluators favor their own generations | https://arxiv.org/abs/2404.13076 | Self-preference grows with self-recognition: a model grading its own kind of output is biased | abstract |
| S10 | METR, measuring ability to complete long tasks | https://arxiv.org/abs/2503.14499 ; https://metr.org/blog/2025-03-19-measuring-ai-ability-to-complete-long-tasks/ | The 50% time horizon doubled about every 7 months (4.3 months in the 2026 update); the 80% horizon is about 5x shorter - reliability falls with task length | abstract |
| S11 | Cognition, "Don't build multi-agents" and the 2026 follow-up | https://cognition.ai/blog/dont-build-multi-agents ; https://cognition.ai/blog/multi-agents-working | Agents that do not share context make conflicting decisions; the follow-up keeps writes single-threaded but accepts agents that contribute judgment | abstract |
| S12 | Google testing blog, flaky tests | https://testing.googleblog.com/2016/05/flaky-tests-at-google-and-how-we.html | About 16% of tests showed some flakiness; reruns of failing tests and quarantine keep them off the critical path | abstract |
| S13 | Meta, TestGen-LLM (FSE 2024) | https://arxiv.org/abs/2402.09171 | Generated tests are kept only if they build, pass reliably on repeated runs and add coverage; repeated runs are the cheap flake filter | abstract |
| S14 | Software Engineering at Google, ch. 14 "Larger testing"; ICST 2023 hermetic ephemeral environments | https://abseil.io/resources/swe-book/html/ch14.html ; https://conf.researchr.org/details/icst-2023/cciw-2023-papers/3/How-we-use-Hermetic-Ephemeral-Test-Environments-at-Google-to-reduce-Test-Flakiness | Tests are sized by resources, and hermetic, ephemeral systems under test reduce flakiness at the price of start-up time | abstract |
| S15 | SWE-Perf; SWE-fficiency | https://arxiv.org/abs/2507.12415 ; https://arxiv.org/abs/2511.06090 | Performance tasks are scored by runtime against the unchanged code with correctness kept; agents reach well below expert speedups (<0.23x on average in SWE-fficiency) | abstract |
| S16 | GitHub Spec Kit; Kiro specs | https://github.github.com/spec-kit/ ; https://kiro.dev/docs/specs/correctness/ | Specification first: requirements (Kiro: EARS acceptance criteria, then properties checked by property-based tests), plan, tasks, then implementation | abstract |
| S17 | Kent Beck, "Augmented coding: beyond the vibes" | https://tidyfirst.substack.com/p/augmented-coding-beyond-the-vibes | TDD as the guard for an agent building a performance-competitive library, watching for disabled or deleted tests | abstract |
| S18 | OpenAI, harness engineering | https://openai.com/index/harness-engineering/ | Engineers' work moved to environments and feedback loops: the app's UI, logs and metrics made legible so the agent reproduces and validates its own fixes; boundaries enforced by structural tests | abstract |

Where they disagree:

| Question | One side | Other side | Bearing here |
| --- | --- | --- | --- |
| How detailed is the spec before work? | S1: product-level and ambitious; granular technical detail cascades errors | S16: requirements, design and task lists up front | Design's "not a line-by-line design" (T `requirement-package.md:231-232`) sits with S1 |
| Should the implementer see the checks? | S1, S2, S16, S5: visible contract or feature list, tests read-only to the coder | S7, S8: visible tests invite exploitation; hidden tests (benchmarks) avoid it | A visible check line plus a Test-owned run that the target cannot edit is S1/S2's middle |
| Separate verifier or not? | S1, S6, S9: separate, skeptical, fresh context | S11: split context makes conflicting decisions; S1 itself: overhead for tasks inside solo capability (20x cost in one run) | Scale the verifier with task size, not by default |
| Task size | S2: one feature per session | S1 (later model): sprint split dropped; S10: horizon grows fast but reliability at 80% lags | Enlarge in steps, with a reliability-type measure (C1, C2, C7) |
| Realism vs speed | S2: end-to-end in a real browser finds more | S14: hermetic and small is fast and stable; S4: clean isolation per trial | Wakeflow's "real environment" has no isolation or reset facts in code (§1b) |

## 4. Options, in terms of the one backbone

Backbone steps (T `backbone-and-measurements.md:10-20`): 0 requirement, 1 claim, 2 plan, 3 deliver, 4 work, 5 result, 6 review, 7 test, 8 complete.

### 4A. Design sets the ambition and the definition of done

| Item | Content |
| --- | --- |
| Backbone step | 0 (requirement); read at 2 (plan) and 6/7 |
| What changes | Design writes, under each criterion, an indented "check" line: what is observed, by which command or action, run by whom (target, test step, Controller), in which environment, against which baseline. Design also offers, in the conversation, the larger version of the goal and how it would be staged (one bigger package, or a package now plus parked packages with triggers) |
| Uses what exists | Indented lines are already part of `ac-N` text, so they reach the summary, the anchors and the steps unchanged (C `markdown-sections.ts:117-141`); the two check forms and the baseline sentence (T `requirement-package.md:127-170`); parked packages with `parked.trigger` (T `design SKILL.md:121-125`); "two to four real alternatives" (T `requirement-package.md:38-41`) |
| Missing | Nothing checks that an anchor's probe or a step follows the check line (I); the summary cuts a section at 4,000 code points, so 15-20 criteria with check lines will be truncated in what the user confirms (C `requirement/decide.ts:75`; I for the count) |
| New state / event / tool / Schema | None. Text in the Design reference, plus one sentence in the Controller's planning reference ("the probe is the criterion's check line, or the decision says why not") |
| Who drafts | Design drafts, user confirms; the Controller transcribes |
| Cost | Agent text and artifact rebuild only (tier 1); Design time per package rises (D5) |
| Risks | The user confirms checks they cannot judge (mitigate: the user-facing part is "who runs it and where"; commands stay facts from the code); ceremony grows (D6 already over target); a check named before the code is read in depth may be wrong - Design runs nothing (T `design SKILL.md:44-47`) |
| Shows whether it worked | C5 (`accepted-unchecked` → 0), C3 review time down, C1/C2 unchanged or better, D5 requirement phase time, C7 not up |

### 4B. Test designs the verification before the work and runs it after

Three placements, cheapest first:

| Variant | Backbone step | What it needs | Independence | Tag |
| --- | --- | --- | --- | --- |
| B1 Plan in the landing document | 0 | Design (or the Test window, at the user's request, with Design attaching the file) writes a verification plan inside the testing decision: one given/when/then per criterion, environment and reset, exclusive resources, check baselines and their source, a time budget per step. The Controller later transcribes it into the frozen contract instead of authoring. Uses: the test environment is already the landing document (C `demand-authority.ts:99`); the testing decision is already in the summary (C `requirement-sections.ts:150`); a test package can select attachments as authority (C task-package schema `selectedAuthorityRefs` ≤32). Needs text in Design, Test (identity sentence), Controller planning; the Test surface instruction text forbids work outside a Controller assignment, and changing it is a managed-text change with a history entry (C `support-memory-authority.ts:121`; CLAUDE.md "Managed text is admitted by exact body") | Plan written before any code exists, by someone other than the implementer, confirmed by the user; the Controller's deviations are visible only by reading both (I) | C/T as cited; I |
| B2 Contract planned at claim, delivered after implementation | 2 | `deriveTestPlanningBlockers` drops the "all accepted" condition; implementation planning stays open while a test target is only planned; the test package gains `dependsOn` so `prepare_delivery` refuses `dependency-pending` until the named targets are accepted (the mechanism exists for implementation packages: C `tasking/decide.ts:386-402`; study B1 cites `delivery/decide.ts:202,222`); `implementationBaselines` (minItems 1, C task-package schema) moves from the package to the attempt. Schema change in task package and attempt; no new state, but changed admission rules and a new route ordering | The frozen contract predates the implementation by construction (C would hold it) | C cited; I for the design |
| B3 Verification design as the Test window's first delivery | 2-6 | A new work type or test phase ("contract drafted, awaiting freeze"), a new delivery shape to the Test window, a review decision on a draft. New state, events and Schema members | Strongest separation, highest ceremony | I |

| Item | Content |
| --- | --- |
| Tool access and write guard | B1: none (Test already has `import`, `record_evidence`, `status`; writes in `harnesses/`). B2: none for Test. B3: an import shape for a draft. In every variant the independence the run needs is "the target cannot edit what Test runs": today nothing stops a target editing the Test surface or Test editing product worktrees (C write guard `:56-64,176-192`); adding the configured repository roots to the guard for the `test` role, and the Test surface for `product`, is the S7-type "read-only tests" control (study C6 `:158` proposes the first half) |
| How independence is kept | Plan author ≠ implementer (Design/Test vs product window); runner ≠ implementer (Test); verdicts bind (C `result-review/decide.ts:633-662`); the check line is visible to the target (S1/S2 model) but the harness and its run are Test's |
| Cost | B1: text only, three skills plus one managed text; B2: tasking/delivery code, two Schemas, scenario updates; B3: large |
| Risks | The user confirming a plan they cannot evaluate (keep it in observable terms); a plan written before the code is wrong in details and, being frozen, cannot be corrected by another attempt (L8) - so B1 should let the Controller adjust step wording at freeze time with a stated reason; the target "teaches to the test" when it sees the exact steps (S7, S8) |
| Shows whether it worked | C10 and D9 (first walk), C1/C2 for test targets, test attempts per target (C2 distribution), C4/C5 with steps as basis, C7 |

### 4C. Test owns verification assets across Demands

| Item | Content |
| --- | --- |
| Backbone step | 7 (test) writes them; 0 (requirement) reads them |
| Today | Directories exist and are tracked; nothing reads them; no record links a harness to a step; the Test surface instruction file cannot hold notes (Wakeflow rewrites it); unreliable checks live only in the user's `REVIEW.md`, which Test never reads (§1b) |
| What would have to be recorded for the next Demand to find and trust it | Per harness: path, digest, the Demand and step that last used it, the product commit it ran against (record it as `document` or `test-output` evidence at use - the kinds and managed-path source exist, C `evidence/contract.ts:21-33`). Per check baseline: command, revision, runtime, date, failing names, wall time and run count. Per flaky check: runs and outcomes (the `flaky` classification already demands "how many times and what each run did", T `test-execution.md:70-72`). Per performance check: N runs, median and spread, the machine |
| Smallest form | An inventory file under `harnesses/` kept by the Test window (text), cited by Design in the testing decision the way it cites `REVIEW.md` and known baselines (T `requirement-package.md:27-30,160-170`). Later: a `status` fact listing inventory entries older than the product's head (I) |
| New state / event / tool / Schema | None for the file; a step `durationMs`/`runs` member would be a Schema change in the import request (C step schema `:451-493` has none) |
| Cost | Text in the Test and Design skills; Test turn time per run |
| Risks | Stale harnesses trusted because they exist (needs the commit it ran against); performance numbers from a busy machine (S14, S15); the inventory becoming a second authority beside records (the surface text says notes are not workflow state, C `support-memory-authority.ts:122`) - keep it advisory, evidence-backed |
| Shows whether it worked | D5 (fewer "not measured" baselines, faster drafting), C2 test attempts, flaky reruns (no measure yet: count of `flaky` classifications per archive would be a new row for `wf metrics demands`) |

### 4D. Bigger targets: what breaks first at ten times the size

Ordered by how soon it binds (I for the order; each limit read in code):

| # | Limit | Value | Effect at 10x | Where |
| --- | --- | --- | --- | --- |
| 1 | Review: the Controller must read the whole diff, one review unit per result | review already > work on small targets | Review time grows with the diff; the Controller's context is the most compacted (Controller 3 of 4 compactions, 195 of 291 prompts in 13 test workspaces) | T `review-and-completion.md:23-24`; catalogue `:126,138`; `open-items.md:936` |
| 2 | Commits auto-recorded per import | 8 | Commits 9+ show as unverified (`commits-unobserved`) | C `result-review/service.ts:752-756`; `demand-judgment.ts:260-265` |
| 3 | Summary section | 4,000 code points | A long criteria list or verification plan is cut in what the user confirms | C `requirement/decide.ts:75` |
| 4 | Criteria under real-environment | ≤20 (one step each) | A bigger requirement cannot use the Test window without merging criteria | C schema `:463`; `tasking/decide.ts:311-338` |
| 5 | Delivery prompt | 4 anchors listed; goal 2,048, focus 2×512, boundary 1,024; 65,536 total | The target depends on reading the package; prose budget is tight for a large goal | C `prompt.ts:195,307-322`; prepare schema `:61-78`; `prompt-digest.ts:20` |
| 6 | Rework brake | third rework refused | Large changes needing several rounds escalate to the user | C `result-review/decide.ts:458,488` |
| 7 | One active lineage per repository | 1 open target per repository | A large change in one repository cannot be split into parallel targets; only continuation after an accept | C `tasking/decide.ts:165-191` |
| 8 | Wake-up and stall | one-time wake-up ~20 min, re-armed each time; stall = idle 10 min after landing; callback silent after 10 min | A two-hour target costs about six Controller turns of waking (I); a working window is never judged stalled (screen must be idle) | T `planning-and-delivery.md:348-360`; C `src/application/observation/window-judgment.ts:130-134,231-255` |
| 9 | Target context | nobody observes a compaction; the target is told to re-read package and plan | Product windows have had 0 compactions so far (13 test workspaces, real Demand) - unmeasured at 10x | T `craft.md:51-53`; study B2 `:136`; catalogue `:138`; `next-versions-plan.md:22` |
| 10 | Task package and report lists | anchors ≤32, commits ≤64, evidence locators ≤64, text 16,384 / 8,192 | Far away | C task-package schema `:88,222`; import schema |

Cost of enlarging: none in code to try it; the risk is quality (S10: reliability falls with length) and review load. Measures: C7 first (owner's rule, `:110`), then C1, C2, C3, B3, D4, E5.

## 5. Recommendations

### Three changes to make first (each small enough for the next real requirement)

| # | Change | Why first | Type and cost | Read afterwards |
| --- | --- | --- | --- | --- |
| R1 | **A check line under every criterion** (4A): what is observed, how, run by whom, against which baseline; the Controller's anchor probe or step follows it or the decision says why not | It moves "how will this be checked" from review time to before the work, with zero code (indented lines already ride in `ac-N`); it targets L2, L6, L7 and the review third (C3) directly | Text: Design reference, Controller planning reference; artifact rebuild | C5 `accepted-unchecked`, C3, C1/C2, D5, C7 |
| R2 | **Choose real-environment for the next requirement that has runtime or cross-repository behaviour, with a verification plan written in the landing document before publication** (4B-B1); the Controller transcribes it into the frozen contract and names any change it made | It is the cheapest way to get the first real walk of the Test half (C10, D9) and to test whether a pre-work plan survives the implementation, without touching admission rules; the plan reaches the user through the summary's testing-decision section | Text: Design reference (plan form, ≤4,000 code points), Controller planning reference (transcribe, state deviations); Test text unchanged if Design drafts | C10, D9, test attempts (C2), steps as basis in C4/C5, C7 |
| R3 | **The Test window records how each check ran**: wall time and run count in each step's `observed`, multi-run steps for anything timing-related (N runs, median, threshold relative to the baseline run) so a performance step does not depend on reruns (`flaky-repeat` refuses a second), and an inventory file under `harnesses/` with the commit each harness ran against | Gives the first data on check speed, flakiness and realism at no Schema cost; prepares 4C; matches S12-S15 | Text: Test skill and reference; Design reads the inventory like `REVIEW.md` | Timing readable from evidence; D5; flaky count (needs a new `wf metrics demands` row - I) |

Deliberately not first: B2 (admission change), B3 (new state), guard extension for the `test` role (wait for a real case of Test editing product code), bigger targets (wait for C7 on one more real Demand, per the owner's rule).

### What cannot be decided without a real requirement through Design and Test

| Question | Why only a real run answers it | Measure |
| --- | --- | --- |
| Can the user judge the check lines and the verification plan at confirmation, or do they rubber-stamp them? | Confirmation quality is invisible in records (only an agent-supplied timestamp, study A2c) | D5, preview count, corrections after publication |
| Does a plan written before the code survive the implementation, or does the Controller rewrite most steps at freeze? | Depends on real code and real environments | Diff between landing plan and frozen contract (by reading; no tool) |
| Does a test delivery work on the real host at all (setup, attached worktrees, evidence recording, callback)? | Never walked outside the lab (`measurement-inventory.md:84`; E9 lists "Test delivery") | C10, E9 |
| How long do real checks take, and how flaky are they (the precedent: two unstable performance tests)? | No timing record exists anywhere | Step timings from R3 |
| Is the ≤20-criteria / one-step-per-criterion rule binding in practice? | Depends on real package size | Criteria count per real package |
| Does review time fall when checks are declared up front, or does the Test run add its own review? | C3 has n=1 and predates 1.4.7 | C3, D4, D7 |
| Do product windows compact on larger targets, and does quality hold? | Product windows: 0 compactions observed so far | E5 (window census), C7, C1, C2 |
