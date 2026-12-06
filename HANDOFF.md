# Project Handoff State

- **Last Updated By:** Claude (implementer, scripted player and catering, 2026-12-07)
- **Current Goal:** Catering orders are built and the scripted player now plays them better (plan `doc/plans/2026-12-06-catering.md`, section "Player policy round"). Remaining work is the user's decision on the verdict below.
- **Recent Changes & Files Touched:**
  - Scripted player (`src/harness/player.ts`, `journey.ts`, `args.ts`, `player.test.ts`): with `--catering` it declines offers for the rice bowl and pumpkin soup (their lines cannot fill an order) and for a dish whose slowed-line pantry is paused, runs the accepted dish line at pantry interval 20, sets the day's boosted intervals after the branch policy (a branch copies the pantry intervals), and waits a day to open a branch whose test day earns under $250 (`BRANCH_MIN_EXPECTED`). Journey output prints "(N declined)".
  - Root causes found: rice bowl orders 7 of 28 done (stove-bound line); the chain delay was branch luck (a branch keeps the test-day result of its opening day, run from a ratings snapshot), not missed orders.
  - Measurement: `doc/plans/2026-12-01-rule-perks.md` section "Meta baseline with drinks and catering (2026-12-07)": run 2 chain day median 22 (mean 22.4, was 23 / 23.5 before drinks), FP 38; with `--catering` 21 (21.9).
- **Active Decisions / Constraints:**
  - Default and `--no-catering` runs are byte-identical to before (13 layouts, journey and meta 8 seeds, `cmp`). No sim rule or `CATERING_*` number changed.
  - Catering player, 20 seeds: completion 91% (band 50-85%), share 2.7% (band 3-8%), chain end screen 28 / 31 (not later), restaurant 16 / 17, reputation 4.14, no loss days. Meta run 2 max chain day 28 vs 24 (one weak-branch seed). Not all plan targets met, so `--catering` stays opt-in (flip `let catering = false` in `args.ts` to make it default).
  - `--rule-compare` was not re-run; the per-rule table in the rule-perk plan still has pre-drinks numbers.
  - Wall-clock perf tests (`src/harness/perf.test.ts`) fail when the machine is loaded; run them alone.
- **Exact Next Step:** The user decides: accept 91% completion and 2.7% share as meeting the intent (then make catering default), tune `CATERING_*` once more, or leave it opt-in. Ideas: apply the branch test-day floor and the plain-interval order to the default player too (would change hashes), re-run `--rule-compare --seeds 20` on the drinks baseline.
