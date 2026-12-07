# Project Handoff State

- **Last Updated By:** Claude (implementer, oven follow-ups, 2026-12-07)
- **Current Goal:** The oven follow-ups are finished (plan `doc/plans/2026-12-07-oven-followups.md`): Parts A and B built, Part C (cheaper branch kitchens) measured and rejected by its gate. `--pizza` is still opt-in.
- **Recent Changes & Files Touched:**
  - Pro oven: $140, restaurant tier, 40 ticks (`src/content/buildings.ts`, `src/sim/*`, `src/persist/save.ts`, `src/ui/palette.ts`, `undo.ts`). The scripted player does not build it.
  - Pizza taste 90 in summer, 125 in winter (`src/content/seasons.ts`). Hover text merges identical item lines (`src/ui/tileInfo.ts`).
  - Garlic bread is a side add-on: `DishDef.side`, `SIDE_MENU_CAP` 1, reject `too many sides`, offered after the drink (`src/sim/customers.ts`, `commands.ts`), "Sides (n/1)" group (`src/ui/MenuPanel.tsx`, `menuView.ts`), $3.00. `garlicBreadLine` gained a fries line (dough pantry 80 ticks).
- **Active Decisions / Constraints:**
  - No save version bump. An older build cannot read a save with a pro oven.
  - 20 seeds `--pizza` after Part A: chain end screen 29 / 31, no loss days, pizza 16.9% of restaurant sales (oven plan target 5-12%, not tuned).
  - Part C: with branch kitchens at 50% the chain end screen was 25 / 28 without pizza and 26 / 28 with it (28 / 31 and 29 / 31 now), so the rule was not kept. The one-day gap comes from the about $701 the flagship spends on pizza before the first branch.
  - A $3.00 side on $3.00 fries is rarely affordable (budget is 100 to 160% of the first liked dish): `garlicBreadLine` sells 9 to 13 sides for 37 or 38 served.
  - Work in a worktree; commit and push each finished piece (CLAUDE.md Workflow). Wall-clock perf tests (`src/harness/perf.test.ts`) fail on a loaded machine; run them alone.
- **Exact Next Step:** The user decides: (a) take the 50% branch rule anyway (every run's chain end screen about 3 days earlier, pizza still a day behind), (b) make `--pizza-for-soup` the default, or (c) leave pizza opt-in. Also open: whether the side price should drop so more customers can afford it.
