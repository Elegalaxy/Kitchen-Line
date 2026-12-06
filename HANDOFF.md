# Project Handoff State

- **Last Updated By:** Claude (implementer, catering orders, 2026-12-06)
- **Current Goal:** Catering orders are built (plan `doc/plans/2026-12-06-catering.md`, Steps 0 to 5 `done`). Remaining work is the user's decision on the scripted-player verdict below.
- **Recent Changes & Files Touched:**
  - Sim: `src/sim/catering.ts` (`cateringOffer`, `setCatering`, `stepCatering` after `matchShelf`, `closeCatering` in `endDay`), command `setCatering`, reject reason `no catering offer`, event `catering`, `pushRatings` in `reviews.ts`, constants `CATERING_*`, optional `GameState.catering` and `DayStats.catering` (validated in `persist/save.ts` when present, no version bump), `DaySummary.catering`.
  - UI: `src/ui/cateringView.ts`, a "Catering order" card in `MenuPanel.tsx` (build phase), a chip on the Orders strip title row, a "Catering" row in `DaySummary.tsx`. Not undoable.
  - Harness: player option `catering`, `--catering` / `--no-catering` (default off), journey lines and per-day tag, `restaurantMetrics`.
  - Docs: GAME_DESIGN 6.5 (new), 6.2, 6.3, 7, 9, 10, changelog.
- **Active Decisions / Constraints:**
  - User-approved defaults: walk-ins before catering, pay = reference price, missed order = 1 star x weight 3.
  - Measured (20 seeds, scripted player accepting every offer, bonus tuned 50 to 100): completion 75%, 3.2% of restaurant sales, no loss days, reputation 4.133 vs 4.137, restaurant end screen a day earlier, chain end screen same median (28) but max 32 vs 31 (meta run 2 max 29 vs 24, one seed). Strict "not later" target missed at the maximum, so the player accepts catering only with `--catering`.
  - Runs that never accept an order are byte-identical (13 layouts, journey and meta, `--no-catering`).
  - The due time is clock 17:19 (tick 1380), not 17:00. Wall-clock perf tests (`src/harness/perf.test.ts`) fail when the machine is loaded; run them alone.
  - Browser pane check was at 375, 1024 and 1280 px; the done and missed chip states were not played in the browser (view tests only).
- **Exact Next Step:** The user decides: make catering default for the scripted player despite the +1 day chain maximum (flag in `args.ts`), tune once more (`CATERING_DAY_MODULUS`, quantities), or leave it opt-in. A smarter scripted player (decline an offer when its dish line is down) would use the feature better.
