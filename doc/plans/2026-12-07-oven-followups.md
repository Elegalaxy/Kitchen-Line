# Oven follow-ups (pro oven and pizza taste, garlic bread as a side, cheaper branch kitchens)

Status: Parts A and B done. User approved the recommended defaults on 2026-12-07: pro oven $140 at the restaurant tier (the scripted player does not build it); pizza taste summer 90 / winter 125, no garlic bread taste; garlic bread gets its own side cap of 1, one side plus one drink per customer, price $3.00; cheaper branch kitchens at 50%, gated on measurement (an earlier chain end screen for all runs is accepted).

Follows `doc/plans/2026-12-06-oven.md`. Executed in the order A, B, C.

Rules: one commit per part after `npm run typecheck`, `npm run lint`, `npx vitest run --exclude src/harness/perf.test.ts`, then the perf test alone. Before each commit: `git fetch origin main`, rebase onto `origin/main`, push `HEAD:main`. Never force-push. No save version bump. Allowed status values: `todo`, `done`, `verified`, `failed`, `blocked`.

Hash check: every layout of `--list` (`--seed demo --days 5`), `--journey --seeds 8 --no-pizza` and `--meta --seeds 8 --no-pizza`, saved before each part and compared with `cmp` after it.

## Part A: pro oven and pizza season taste

- Status: `done`
- Progress: 2026-12-07: built as planned; the hover lines are merged (view test). Typecheck, lint, 895 tests and the perf test (alone) pass. Hash check: all 18 outputs (15 layouts, journey and meta 8 seeds `--no-pizza`, `--list`) identical; `pizzaLine` runs 5 spring days, so the new taste does not show there. 20-seed `--pizza` runs below: both targets met (chain end screen 29 / 31, no loss days); the pizza share rose from 15.4% to 16.9%, still above the oven plan's 12%, not tuned.
- Pro oven: `pro: { cost: 14000, requiresTier: 'restaurant' }`, 60 ticks to 40, same pattern as the pro fryer and stove.
- Pizza taste: summer 90, winter 125. Runs that never unlock pizza stay byte-identical; `--pizza` runs change.
- Hover lines: identical item lines on a tile are merged ("Rolled dough ×2: does not spoil").
- Targets (20 seeds, `--journey` and `--meta` with `--pizza`): no loss days; chain end screen not later than 29 / 31 (median / max); report pizza share (was 15.4%) and waste. A miss is recorded, not tuned.

| 20 seeds, `--pizza` | Before (oven plan) | After Part A |
| --- | --- | --- |
| Chain end screen, median / max | 29 / 31 | 29 / 31 |
| Restaurant end screen, median / max | 16 / 18 | 16 / 18 |
| Days with a loss (journey) | 0 of 575 | 0 of 575 |
| Pizza share of restaurant sales | 15.4% | 16.9% |
| Pizzas a day (median) | 24 | 28 |
| Waste spoiled in service a restaurant day | 76.3 | 76.4 |
| Left at close a restaurant day | 18.3 | 17.9 |
| Meta run 2 chain end screen, median / max | 23 / 25 | 23 / 25 |
| Meta pizza share, run 1 / run 2 | 15.4% / 11.3% | 16.9% / 11.4% |

## Part B: garlic bread as a side add-on

- Status: `done`
- Progress: 2026-12-07: built as planned. The menu panel renders drinks and sides with one shared group component. Typecheck, lint, 903 tests and the perf test (alone) pass. Browser check at 375, 1024 and 1280 px on `?layout=garlicBreadLine`: the "Sides 1 / 1 on menu, full" group shows, no sideways scroll, 44 px toggle, no console errors. Hash check: only `layout-garlicBreadLine` differs (expected).
- `garlicBreadLine` (seed demo, 5 days; the CLI labels all add-ons "drinks"): sides sold 10 / 13 / 13 / 13 / 9 for 38 / 37 / 38 / 37 / 38 served; waste (all items, fries included) 13 / 9 / 10 / 9 / 14. The dough pantry runs at 80 ticks (at 40: the same sales, waste 20 to 24).
- Note: a customer's budget is 100 to 160% of their first liked dish, so a $3.00 side on top of $3.00 fries is only affordable to customers whose first liked dish was dearer.
- `DishDef.side` next to `addOn`; `SIDE_MENU_CAP` 1, counted apart from drinks; a customer takes at most one drink and one side; garlic bread $3.00.

## Part C: cheaper branch kitchens (measurement-gated)

- Status: `todo`
- `BRANCH_KITCHEN_PERCENT` 50: a branch open and a refit charge half of the kitchen value; closing refunds the kitchen part paid.
- Targets: `--pizza` chain end screen median and max not later than `--no-pizza` under the new rule; 20/20 seeds reach it; no loss days. If missed, no rule change is committed.
