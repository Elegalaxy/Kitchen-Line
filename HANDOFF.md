# Project Handoff State

- **Last Updated By:** Claude (implementer, catering pairs + dessert pack, 2026-12-17)
- **Current Goal:** Two packs built and measured: two-dish catering orders (plan `doc/plans/2026-12-17-catering-pairs.md`) and the Dessert pack (`2026-12-17-dessert.md`). Both are opt-in for the scripted player (`--catering`, `--dessert`); default outputs are byte-identical to before. Prestige work from the tiercheat/goldtier chats is unchanged (see its plans).
- **Recent Changes & Files Touched:**
  - Catering pairs: `CateringOrder.second` and `nextCateringDay` in `src/sim/catering.ts`, constants `CATERING_PAIR_*`, save validation only when present, `cateringView.ts` / `MenuPanel.tsx` / `OrdersStrip.tsx` (two dish rows, chip tooltip, "Next catering day" line), player/journey support.
  - Dessert pack: Freezer (`freezer` BuildingKind through sim, save, UI, canvas), milk / ice cream / sundae, melt `MELT_SPOIL_TICKS` 300, third add-on group (`DishDef.dessert`, `DESSERT_MENU_CAP` 1, `addOnGroup` in `src/sim/menu.ts`), Desserts block in the Menu tab, dev layout `dessertLine`, player project `dessert` (`--dessert`).
  - No save version bump; new fields optional.
- **Active Decisions / Constraints:**
  - Catering pairs, measured (20 seeds): completion 84%, catering 2.7% of restaurant sales, 0 loss days, chain end screen 28 / 30 (none 28 / 31). Quantities tuned 4 to 7 -> 4 to 8. Stays opt-in only because the scripted player opts in; one line in `args.ts` turns it on.
  - Dessert, measured: 1.0 to 1.1% of restaurant sales after prices $1.50 / $2.50 -> $2.00 / $3.50 (only the price moves the share; about 4 sold a day, 17 to 18 melt). Chain end screen median 29 vs 28 in meta run 1, so opt-in. The player sells ice cream only (no sundae).
  - Perf tests and `drinkPool.test.ts` can time out under load; run alone.
  - Work in a worktree; commit and push each finished piece.
- **Exact Next Step:** The user decides whether catering pairs go on by default for the scripted player, and whether desserts need more demand (offer to more customers) to be worth the line. Not browser-checked: the "Next catering day" line (unit-tested only) and the freezer on the canvas (DOM checks only).
