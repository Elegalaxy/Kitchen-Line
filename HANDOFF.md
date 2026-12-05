# Project Handoff State

- **Last Updated By:** Claude (implementer, drinks pack, 2026-12-06)
- **Current Goal:** The drinks pack is built (plan `doc/plans/2026-12-06-drinks.md`, Steps 0 to 6 `done`): a Blender station and two add-on drinks. Open question for the user: the +5-10% restaurant sales target is not met (1.4%), so the scripted player builds drinks only with `--drinks`.
- **Recent Changes & Files Touched:**
  - Blender (restaurant tier, $50, no pro): kind `blender` through `sim/types.ts`, `grid.ts` (`STATION_KINDS`), `stations.ts`, `tick.ts`, `commands.ts`, `persist/save.ts`, UI switches. The stall kit filter already drops it (restaurant-tier building).
  - Content: lemon, fruit, chopped fruit, lemonade ($1.50, unlock $60), smoothie ($2.50, unlock $90) as `DishDef.addOn` (not in the taste pool, trend pool or critic's choice); layouts `lemonadeLine`, `fishAndChipsLemonadeLine`.
  - Rule: drinks have their own menu cap `DRINK_MENU_CAP` 2; a served customer (not a critic) takes the first menu drink on the same pass's shelf by an FNV hash `< ADDON_PERCENT` (80) when budget after the dish covers it (`customers.ts offerAddOn`, `economy.ts recordAddOn`). No RNG draw. Optional `DayStats.addOnsSold` / `addOnRevenue`, `DaySummary.addOns`.
  - UI: Blender palette entry, Menu tab "Drinks (n/2)" group, summary "Add-ons sold" row. Harness: `lemonade` project (blender (9,1) into pass 2), `--drinks` / `--no-drinks`, drink lines in journey and layout output.
- **Active Decisions / Constraints:**
  - Without drinks every old run is byte-identical (11 layouts, journey default). A save with a blender cannot be read by an older build.
  - Why the target fails: a drink sells only with a dish of the same pass (the free side is pass 2), and the budget left after a dish is at most 60% of its price. Only `ADDON_PERCENT`, drink prices and blender ticks were tunable; 9 variants measured (table in the plan).
  - The dev layouts leave the lemon pantry at 20 ticks, so they waste about 30 drinks a day; a player should slow it (the script uses 80).
  - Pre-existing: the Recipe button in the Menu tab is 53x32 px at 1024 px width (under 44 px).
  - Work in a worktree; commit and push each finished piece (CLAUDE.md Workflow).
- **Exact Next Step:** The user decides how to get drinks to matter: (a) leave them as a small extra, (b) let a drink sell with a dish from any pass, or (c) a second drink slot per pass (rule changes, GAME_DESIGN 6.2). Then re-run `npm run sim -- --journey --seeds 20 --drinks` against the baseline. Playtest asks: build a Blender, unlock lemonade, list it in the Menu tab and check the Add-ons sold row in the day summary.
