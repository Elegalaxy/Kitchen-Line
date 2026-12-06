# Project Handoff State

- **Last Updated By:** Claude (implementer, oven pack, 2026-12-07)
- **Current Goal:** The Oven pack is built (plan `doc/plans/2026-12-06-oven.md`, Steps 0 to 6 `done`). A restaurant-tier Oven ($70, 60 ticks) bakes dough; pizza (rolled dough on a chopper, oven crust, assembler with sliced tomato and cheese, $14.00) and garlic bread (oven alone, $5.00) are two new dishes. Remaining work is the user's decision on the verdict below.
- **Recent Changes & Files Touched:**
  - Sim and save: `oven` kind beside the blender everywhere (`types.ts`, `grid.ts`, `stations.ts`, `transfer.ts`, `tick.ts`, `commands.ts`, `game.ts`, `logistics.ts`, `spoil.ts`, `blueprint.ts`, `persist/save.ts`); no pro oven; save version unchanged (an older build cannot read a save with an Oven).
  - Content: items dough / rolledDough / crust / pizza / garlicBread, oven building, three recipes, two dishes, dev layouts `pizzaLine` and `garlicBreadLine` (`src/content/*`).
  - UI: palette speed text, building info, canvas, Inspector, block reasons (`src/ui/*`). Menu cap stays 6 (14 dishes + 2 drinks).
  - Scripted player (`src/harness/player.ts`, `args.ts`, `cli.ts`, `journey.ts`): PIZZA project (14x11 grid, built last), `--pizza`, `--pizza-for-soup`, `--no-pizza`; journey line "pizza on the menu".
- **Active Decisions / Constraints:**
  - Runs without an Oven (and `--no-pizza`, the default) are byte-identical (13 layouts, journey and meta 8 seeds, `cmp`).
  - 20-seed measurement (plan Results): `--pizza` after one tuning round (pizza $14, oven 60 ticks, pizza pantries 40): pizza 15.4% of restaurant sales (target 5-12%), no loss days, restaurant end screen 16 / 18, chain end screen 29 / 31 against 28 / 31 (median a day later: branches cost the value of the kitchen, the pizza line makes them dearer). Opt-in.
  - `--pizza-for-soup` (soup leaves the menu, pizza also sells in autumn): chain end screen 26 / 28, meta run 2 21 / 23, share 23.8%. Meets every target except the share.
  - Garlic bread is never built by the scripted player (only the dev layout). The "2x soup sold 0" issue line is old (also without pizza).
  - Wall-clock perf tests (`src/harness/perf.test.ts`) fail when the machine is loaded; run them alone.
- **Exact Next Step:** The user decides: accept a pizza share of about a quarter (then make `--pizza-for-soup` the default: flip `pizza` / `pizzaForSoup` in `args.ts`), tune once more, or leave pizza opt-in. Ideas: give garlic bread a role (a side add-on? it competes for dish slots), a pro oven, seasonal taste entries for pizza, a cheaper branch blueprint value for the pizza line.
