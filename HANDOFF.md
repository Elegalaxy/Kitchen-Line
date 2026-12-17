# Project Handoff State

- **Last Updated By:** Claude (implementer, Gold challenge + play tier, 2026-12-17)
- **Current Goal:** Prestige tiers (plan `doc/plans/2026-12-16-prestige-tiers.md`) gained two user-approved changes, both built: Gold challenge (`doc/plans/2026-12-17-gold-challenge.md`) and play tier (`doc/plans/2026-12-17-play-tier.md`). Other agents' work (tiercheat dev param and 4th-branch policy, catering pairs, dessert pack) is in their own plans.
- **Recent Changes & Files Touched:**
  - Gold challenge: `PrestigeTierDef.patienceDelta` (Gold -20), `patienceDeltaOf` (`src/sim/prestige.ts`), applied in `drawCustomer` (`customers.ts`, after the draw; critics untouched). Harness `--start-tier N` (`--meta`, `startTierMeta`). UI: "Customer patience ▼ -20%" row in the Franchise Prestige section, `PrestigeConfirm`, end screen, badge tooltip.
  - Play tier: optional `MetaState.playTier` (`playTierOf`, `choosePlayTier`; `rankUp` clears it; `applyFranchiseStart`, `activeRulesOf`, `chooseRules` follow it), persist validates it, `session.franchiseOut(..., { playTier })`, Franchise modal radio group "Play next run at" (`franchiseView.playTiers`), rule picks above the played slots disabled ("3 slots from Bronze"), top bar badge "(Silver reached)" note.
  - Docs: GAME_DESIGN 8.2 (Patience column, Play tier replaces "No step down"), changelog.
- **Active Decisions / Constraints:**
  - Measured (20 seeds, 3 runs at Gold): patience -20% (and -15%) is within noise for the scripted player: chain end screen median 30 / 25 / 24 against 31 / 24 / 24 rent only, 20/20 finish, 0 loss days; the run 1 max 40 is one seed where the player opens a 4th branch. Targets "median +1..+3" and "max <= 35" are not met; -20 kept as decided. Stronger numbers (-30) untried. Lost-patience per day is not printed by the harness.
  - Default harness outputs are byte-identical (layouts, journey, meta, meta 5 runs, 8 seeds) after both slices. The harness player always plays the top tier.
  - Not browser-checked: the built-in browser pane timed out; UI is covered by render tests only (375 / 1024 / 1280 px layout of the radio rows unseen).
  - Perf tests (`src/harness/perf.test.ts`) fail on a loaded machine; run them alone. `drinkPool.test.ts` can time out under load.
  - Work in a worktree; commit and push each finished piece.
- **Exact Next Step:** The user decides whether the Gold challenge should be stronger (try -30 or add a second lever) and eyeballs the Franchise modal radio group at phone width.
