# Project Handoff State

- **Last Updated By:** Claude (implementer, oven tuning, 2026-12-16)
- **Current Goal:** Oven follow-ups are finished (plan `doc/plans/2026-12-07-oven-followups.md`, Parts A to E). `--pizza` is still opt-in.
- **Recent Changes & Files Touched:**
  - Part D: garlic bread side price $3.00 to $1.50 (`src/content/dishes.ts`, pinned in `content.test.ts` and `menuView.test.ts`; GAME_DESIGN 5.4 and changelog). `garlicBreadLine` (seed demo, 5 days): 11.6 to 16 sides a day, add-on revenue $174 to $120, waste 55 to 33. Only that layout's hash changed.
  - Part E: pizza share tuning measured and rejected, no number changed. Only the plan record was added.
- **Active Decisions / Constraints:**
  - 20 seeds `--pizza`: chain end screen 29 / 31, no loss days, pizza 16.9% of restaurant sales (target 5-12%, not met). Round 1 (popularity 2): 14.2%, chain 29 / 32. Round 2 (refPrice 1100, winter taste 100): 14.3%, chain 29 / 32. Share and pace move together; a rule change would be needed.
  - Part C (cheaper branch kitchens at 50%) stays rejected; the pizza chain end screen is a day behind because of about $701 pizza spend before branch 1.
  - No save version bump. Work in a worktree; commit and push each finished piece. Perf tests (`src/harness/perf.test.ts`) fail on a loaded machine; run them alone.
- **Exact Next Step:** The user decides on pizza: (a) accept 16.9% share, (b) accept a later chain end screen (32) for about 14% share, or (c) make `--pizza-for-soup` the default. Earlier playtest asks still stand.
