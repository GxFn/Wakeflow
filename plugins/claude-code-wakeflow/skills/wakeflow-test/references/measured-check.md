# Measured check

Read this when a step of the contract names the measured check. It measures a
number - a time, a size, a count - over the runs the step fixed, and reads the
verdict once by the step's statistic, spread limit and rule. It is procedure
only: no threshold, no default number of runs and no default spread limit -
what the step does not say, you do not decide. A measured step that names no
form runs as `references/test-execution.md` says.

## What the step gives

- **The metric** and its unit, and the command for one run.
- **The runs**: warm-up runs and measured runs per side.
- **The statistic** (the median, say) and **the spread limit** beyond which
  the runs do not decide (the largest run over the smallest, say).
- **The rule**: absolute - the statistic against a value - or relative to the
  code before the change - the landing's statistic against the base's, the
  base being your own runs of the code before the change, alternating with
  the landing's. The target's own measurements before and after its edits are
  background, never the base.
- **The commits**, when the step runs in your own clones ("Where it runs"),
  as `references/differential-check.md` says under "What the step and the
  package give".

A step that lacks one of these is not run: record it `blocked`, class
`harness-defect`, and say in the recommended action what the step has to
add.

## Where it runs

Whenever a measured check runs in your own clones, "Instruction files in a
clone" and "A repository's own verification entry" of
`references/differential-check.md` hold as written: the entry comes from the
base clone for every side, the landing's included.

- A relative rule runs both sides in your own clones, made as
  `references/differential-check.md` says under "Your own clones", and with
  the reset it describes under "A shared environment" when both sides use one
  real environment.
- An absolute rule runs where the step says, and in your own landing clone,
  made the same way, when it needs dependencies installed or a repository's
  own verification entry - never in a product checkout.
- Install dependencies only in your clones, and only when the confirmed check
  and the step both allow it; a benchmarking tool is a dependency too. Use the
  network only when they allow it.

## The runs

1. Write down the machine facts: the CPU count, the load average before the
   first run and after the last, and anything else you see running.
2. Run the warm-ups of each side; they do not enter the statistic.
3. Run the measured runs, alternating base and landing when there are two
   sides, and record every run.
4. Compute each side's statistic and spread. A side's own spread is this
   form's old-against-old check.
5. When a side's spread is over the limit, the runs do not decide: record the
   step `cannot-conclude`, class `flaky`, owner `test` - `environment` when
   load from outside the run caused it - and do not apply the rule. When only
   the landing's spread is over while the base's is within it, record the
   same and add a line to the risks: the spread may be the change's own, not
   noise.
6. Otherwise apply the rule once. When it holds, the step is `pass`. When it
   does not, find the cause as `references/test-execution.md` says: a miss
   the landing causes is `fail`, class `product-defect`; another cause is
   classed as that cause.

Never run again to turn a miss into a pass, never drop a run and never report
the best run alone.

## Evidence

The step's output file opens with the environment facts
`references/test-execution.md` names, these lines among them:

    form: measured-check.md sha256:<digest of this file as you read it>
    runs: <w> warm-up, <n> measured per side; <statistic>; spread limit <l>

A relative rule adds the commits line of `references/differential-check.md`,
whose clones it used. Then one line per run (side, ordinal, value), each
side's statistic and spread, the rule as the step states it with its result,
and the machine facts.
