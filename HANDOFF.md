# Project Handoff State

- **Last Updated By:** Claude (implementer, rule choice by need, 2026-12-04)
- **Current Goal:** Rule perks (GAME_DESIGN 8.2) are balanced for the scripted player. This round only added a harness policy that picks rules from the kitchen's own numbers.
- **Recent Changes & Files Touched:**
  - `src/harness/franchise.ts`: `ruleNeeds` (score per rule: cents per restaurant day per franchise point, from run-1 day stats), `needRules`, `spendByNeed`; `SpendPolicy.need`, `SpendPolicyRun.needs`; `--spend-compare` has the row "kit+best by need" plus a per-seed picks and scores listing. `bestPair` still uses single-rule policies only. No sim, content or persist change; no hash changed.
  - `src/harness/franchise.test.ts`: scores on hand-made days, two-slot limit, affordability skip, tie order, kit first, existing policies unchanged.
  - Docs: plan section "Rule choice by kitchen need (2026-12-04)" in `doc/plans/2026-12-01-rule-perks.md` (table), one sentence in GAME_DESIGN 8.2.
- **Active Decisions / Constraints:**
  - Result (20 seeds): the need policy picked Trendsetter + Press pass in all seeds and ties the previous best pair (chain day 22, mean 21.9, sales $660.23); current policy is 23 (23.5). Score constants (60% Cold room, 75% Night shelf) were not tuned: the ranking does not depend on them.
  - Approximations: wasted items priced at the mean raw pantry cost, trend sales at the dish refPrice. Not run on a second layout (the journey has no layout option).
  - Timing tests (perf, chain, architecture, player, harness compare) can fail when the machine is loaded; run them alone.
  - Work in a worktree; commit and push each finished piece.
- **Exact Next Step:** No open decision. Optional ideas: a second-layout compare if the journey ever gets a layout option; the earlier playtest asks still stand.
