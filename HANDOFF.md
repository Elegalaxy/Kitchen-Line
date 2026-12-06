# Project Handoff State

- **Last Updated By:** Claude (drinks from any pass, 2026-12-06)
- **Current Goal:** The drinks pack (plan `doc/plans/2026-12-06-drinks.md`, all steps `done`) now meets its target: a Blender station and two add-on drinks, sold with a dish from any pass. Remaining work is playtest and polish.
- **Recent Changes & Files Touched:**
  - Blender (restaurant tier, $50, no pro), lemonade ($1.50, unlock $60) and smoothie ($2.50, unlock $90) as add-ons with their own menu cap `DRINK_MENU_CAP` 2; layouts `lemonadeLine`, `fishAndChipsLemonadeLine`; Menu tab "Drinks (n/2)", summary "Add-ons sold" row.
  - Rule change (user decision): a served customer (not a critic) takes the first menu drink from any pass's shelf, the own pass first (`customers.ts offerAddOn`), by an FNV hash `< ADDON_PERCENT` (80) when the budget after the dish covers it. No RNG draw. Header comment, GAME_DESIGN 6.2 and the Menu note updated; test in `addon.test.ts`.
  - Harness: the scripted player builds the lemonade line by default (`--no-drinks` turns it off); lemon pantry at 40 ticks.
  - Measured over 20 journey seeds: drinks 45 a day, 7.1% of restaurant sales (was 1.4%), no loss days, chain end screen median day 28 / max 31 (no drinks: 29 / 33). Table in the plan.
- **Active Decisions / Constraints:**
  - Without drinks every old run is byte-identical. A save with a blender cannot be read by an older build.
  - Older meta and spend-compare numbers in the plans were measured without drinks; re-run `--meta` / `--spend-compare` for fresh baselines.
  - The dev layouts leave the lemon pantry at 20 ticks, so they waste about 30 drinks a day; the smoothie is unit-tested only (the script never builds it).
  - Pre-existing: the Recipe button in the Menu tab is 53x32 px at 1024 px width (under 44 px).
  - Work in a worktree; commit and push each finished piece (CLAUDE.md Workflow).
- **Exact Next Step:** Re-run `npm run sim -- --meta --seeds 20` for a new baseline with drinks on. Playtest asks: build a Blender, unlock lemonade, list it in the Menu tab, and check the Add-ons sold row in the day summary.
