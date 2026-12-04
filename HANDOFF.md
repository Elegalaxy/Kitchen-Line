# Project Handoff State

- **Last Updated By:** Claude (Cold room price, 2026-12-04)
- **Current Goal:** First playable is finished (Steps 1 to 18 `done`); house rules (8.2) are in. This round measured whether the scripted player is better off buying rules with its points than the seed-money + good-name spend.
- **Recent Changes & Files Touched:**
  - Harness only (no sim, content or save change, no hash changed): `spendWithRules` and `runSpendCompare` in `src/harness/franchise.ts`, `--spend-compare` in `src/harness/args.ts` and `cli.ts`, tests in `franchise.test.ts` and `args.test.ts`.
  - `npm run sim -- --spend-compare [--seeds N]`: run 1 once per seed, run 2 on the same seed and state once per policy (current; kit + each rule; kit + the two cheapest rules; kit + the best pair of the first pass); one row per policy and a verdict line.
  - Docs: GAME_DESIGN 8.2 (one sentence), plan `doc/plans/2026-12-01-rule-perks.md` section "Scripted player buys rules (2026-12-04)" with the table.
- **Active Decisions / Constraints:**
  - Result (20 seeds): kit + Trendsetter + Press pass (16 points) finishes the chain fastest, median day 22, mean 21.9, against 23 and 23.5 for the current spend; Trendsetter alone gets 22 too. Cold room (20 points), Night shelf and Supplier (10 each) stay at 23.
  - The default spend order of the scripted player and of `--meta` is unchanged; rules are only bought under `--spend-compare`.
  - Wall-clock perf tests (`src/harness/perf.test.ts`) and the chain and player tests can time out when the machine is loaded; run them alone.
  - Work in a worktree; commit and push each finished piece (CLAUDE.md Workflow).
- **Exact Next Step:** Cold room level 2 now costs 8 (user decision 2026-12-04; it ties the current policy). Night shelf and Supplier give no day gain at 10 points; the user may revisit those prices. Ideas: pick rules by what the kitchen lacks; prestige tiers stay [later].
