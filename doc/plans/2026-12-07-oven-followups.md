# Oven follow-ups (pro oven and pizza taste, garlic bread as a side, cheaper branch kitchens)

Status: Parts A, B and D done; Part E (pizza share) failed its gate; Part C measured and failed its gate (no rule change). User approved the recommended defaults on 2026-12-07: pro oven $140 at the restaurant tier (the scripted player does not build it); pizza taste summer 90 / winter 125, no garlic bread taste; garlic bread gets its own side cap of 1, one side plus one drink per customer, price $3.00; cheaper branch kitchens at 50%, gated on measurement (an earlier chain end screen for all runs is accepted).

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

- Status: `failed` (the gate was missed; the rule was reverted and is not in the code or GAME_DESIGN)
- Progress: 2026-12-07: diagnosed, built and tested (open and refit at `BRANCH_KITCHEN_PERCENT` 50, close refund unchanged), measured over 20 seeds, then reverted: with the rule the `--pizza` chain end screen is median day 26 against 25 without pizza (max 28 and 28). Only this record and a correction in the oven plan are committed.
- Rule that was tried: open = `floor(value x 50 / 100)` + fee; refit = $250 + `floor(max(0, new - old) x 50 / 100)`; closing still refunds 50% of the value, so it returns the kitchen part paid. `refundOf` and "selling refunds 100%" untouched.
- Money check of that rule: refit then close cannot create money. A bigger kitchen charges half the increase, so the kitchen parts paid add up to the refund; a smaller one charges only the fee and lowers the refund; growing again charges for the increase a second time. A test walked open, grow, shrink, grow with a refit each time and the refund never exceeded the kitchen parts paid. (With odd-cent values two roundings could differ by 1 cent, far below the $250 refit fee; content building prices are whole dollars.)
- Targets: `--pizza` chain end screen median and max not later than `--no-pizza` under the new rule (median missed by a day, max met); 20/20 seeds reach it (met); no loss days (met).

| 20 seeds, `--journey` | No pizza, current rule | Pizza, current rule | No pizza, 50% | Pizza, 50% |
| --- | --- | --- | --- | --- |
| Branch 1 open day, median / max | 19 / 20 | 21 / 22 | 18 / 19 | 19 / 20 |
| Branch 2 open day | 23 / 25 | 25 / 26 | 21 / 22 | 23 / 24 |
| Branch 3 open day | 28 / 30 | 29 / 29 | 24 / 26 | 26 / 27 |
| Chain end screen | 28 / 31 | 29 / 31 | 25 / 28 | 26 / 28 |
| Restaurant end screen | 17 / 18 | 16 / 18 | 17 / 18 | 16 / 18 |
| Days from the restaurant end screen to branch 1, median | 3 | 4 | 1 | 3 |
| Branch spend (open and refit), median | $11,139 | $11,742 | $8,570 | $8,871 |
| Refits a seed, median / max | 0 / 2 | 0 / 1 | 0 / 0 | 0 / 1 |
| Pizza built on day, median / max | - | 15 / 17 | - | 15 / 17 |
| Days with a loss | 0 of 566 | 0 of 575 | 0 of 507 | 0 of 528 |

| 20 seeds, `--meta` (no pizza) | Current rule | 50% |
| --- | --- | --- |
| Run 1 chain end screen, median / max | 28 / 31 | 25 / 28 |
| Run 2 chain end screen, median / max | 22 / 24 | 20 / 22 |
| Seeds reaching the chain end screen, run 1 / run 2 | 20 / 20 | 20 / 20 |
| Days with a loss, run 1 / run 2 | 0 of 566 / 0 of 447 | 0 of 507 / 0 of 408 |

Reading: halving the kitchen part moves both runs about 3 days earlier and leaves the gap of one day. A pizza kitchen adds about $201 of buildings to every branch (half of that under the tried rule), and before the first branch the flagship has also spent about $701 on pizza ($350 grid, $150 unlock, about $201 of buildings): branch 1 opens 2 days later with the 50% rule as well as without it. A cheaper branch kitchen alone cannot close that.

Hash check with the rule: only `--journey` and `--meta` 8 seeds differed (expected); after the revert the source equals the Part B commit.

## Part D: garlic bread side price (2026-12-16 tuning, user-approved)

- Status: `done`
- Progress: 2026-12-16: `garlicBread` refPrice 300 to 150 (`src/content/dishes.ts`, pinned in `content.test.ts` and `menuView.test.ts`; GAME_DESIGN 5.4 and changelog).

| `garlicBreadLine`, seed demo, 5 days | $3.00 | $2.00 | $1.50 |
| --- | --- | --- | --- |
| Sides sold a day (5 days) | 11.6 (10/13/13/13/9) | 13.8 (12/14/18/14/11) | 16.0 (14/19/19/15/13) |
| Add-on revenue (5 days) | $174.00 | $138.00 | $120.00 |
| Waste (5 days, all items) | 55 | 44 | 33 |
| Profit (5 days) | $647.70 | $611.70 | $593.70 |

Chosen: $1.50 (most side sales, floor of about $1.50 respected, margin $1.20). The cheaper side trades about $54 of five-day add-on revenue for 22 more sides and 22 less waste; fries and the other revenue are unchanged. `pizzaLine` stateHash is identical before and after.

## Part E: pizza share tuning (2026-12-16, user-approved, at most two measured rounds)

- Status: `failed` (no candidate met all targets; current numbers kept, no rule or number changed)
- Progress: 2026-12-16: baseline re-measured after Part D (identical to Part A: 16.9%, chain 29 / 31). Two candidates measured with `--journey --seeds 20 --pizza`; neither reached the 5-12% share band and both made the chain end screen max a day later (32 against 31), so the meta run was not spent on them. Reverted before committing; only this record is committed.
- Targets: pizza share of restaurant sales 5-12%; no loss days; chain end screen median / max not later than 29 / 31 and the restaurant end screen not later than the baseline; 20/20 seeds reach the chain end screen. `--no-pizza` runs untouched (no source change committed).

| 20 seeds, `--journey --pizza` | Baseline (1400, pop 3, winter 125) | Round 1: popularity 2 | Round 2: refPrice 1100, winter 100 |
| --- | --- | --- | --- |
| Pizza share of restaurant sales | 16.9% | 14.2% | 14.3% |
| Pizzas a day, median / min / max | 28 / 13 / 31 | 21 / 7 / 31 | 27 / 13 / 31 |
| Restaurant end screen, median / max | 16 / 18 | 17 / 18 | 16 / 18 |
| Chain end screen, median / max | 29 / 31 | 29 / 32 | 29 / 32 |
| Days with a loss | 0 of 575 | 0 of 587 | 0 of 591 |
| Seeds reaching the chain end screen | 20 / 20 | 20 / 20 | 20 / 20 |
| Verdict | current | share still above 12%; end screen later | share still above 12%; chain max later |

Reading: the share and the pace move together. Selling fewer pizzas (round 1) or at a lower price (round 2) leaves the kitchen with less money before the branches, while the other dishes do not make up the difference, so the share only falls about 2.5 points and the chain end screen slips by a day at the max. The 12.6% of the oven plan's round 0 (1100, slower bake and refill) also cost 29 / 34. Reaching 12% with the chain not later would need a rule change (for example pricier or more popular non-pizza dishes), which is outside this tuning. Meta runs were not measured for the failed candidates.
