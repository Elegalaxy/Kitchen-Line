# Project Handoff State

- **Last Updated By:** Claude (implementer, tiercheat: dev prestige param + 4th-branch policy, 2026-12-17)
- **Current Goal:** Prestige tiers (plan `doc/plans/2026-12-16-prestige-tiers.md`, Gold challenge `2026-12-17-gold-challenge.md`, play tier `2026-12-17-play-tier.md`) are built and measured. This round added a dev way to reach tier UI and measured a 4th branch for the scripted player.
- **Recent Changes & Files Touched:**
  - Dev param `?prestige=0..3` (dev builds only, session throwaway): `parseDevPrestige`, `applyDevPrestige` in `src/ui/session.ts`, tests `src/ui/devPrestige.test.ts`. Sets `state.prestige` and `meta.prestige`, one finished run per tier and the points for the next tier, so Rank up is enabled. Example: `?layout=friesSaladLine&cheat=chainwon&prestige=2`, then Franchise shows the Prestige section and confirm.
  - Harness `--fourth-branch` (opt-in, `--meta`): at tier 2+ plays up to 12 days past the chain end screen and opens a 4th branch when affordable and expected profit >= $250 (`src/harness/player.ts`, `args.ts`, `cli.ts`); `formatMetaPrestige(sets, runs, defs)` prints a "4th branch" line for tier 2+.
  - Docs: plan section "4th branch for the scripted player", GAME_DESIGN 8.2 one clause.
- **Active Decisions / Constraints:**
  - Measured (20 seeds, 5 runs, run 5 tier 2 = 14 seeds): 4th branch opens 14/14 on median day 27 (chain end screen day 23 unchanged, max 26), nightly net after the $165 rent median $255 (min $92), opening cost median $5,713, payback 22 nights, FP -2 (speed), 0 loss days. Verdict: not worth it within a run; stays OFF by default.
  - Gold cannot be reached within `--runs 5` (use the other chat's `--start-tier`).
  - Default outputs byte-identical (15 layouts, `--journey --seeds 8`, `--meta --seeds 8 --no-prestige`) against the base commit.
  - Perf tests and `drinkPool.test.ts` can time out under load; run alone.
  - Work in a worktree; commit and push each finished piece.
- **Exact Next Step:** The user decides on the Gold challenge strength (see the Gold plan) and eyeballs the Franchise modal at phone width; browser-check `?prestige=2` URL above.
