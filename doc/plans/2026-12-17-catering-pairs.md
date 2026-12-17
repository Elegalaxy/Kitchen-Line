# Catering pairs (two-dish orders)

Status: Steps 0 to 4 `done`, Step 5 `todo`. User approved the recommended defaults on 2026-12-17: two-dish orders plus a read-only "Next catering day" line (no stored two-day notice). Follows `doc/plans/2026-12-06-catering.md`. GAME_DESIGN 6.5 and 9 are the source of the rules and numbers.

Goal: some catering days offer two dishes (for example 5 fries and 6 salad). Each line pays its own reference price per copy; a bonus is paid once when both lines are full; any short line at the deadline misses the whole order. Runs that never accept an order (every run without the scripted player's `--catering`) stay byte-identical.

Rules: one commit per step after `npm run typecheck`, `npm run lint`, `npx vitest run --exclude src/harness/perf.test.ts` (perf test alone after sim steps); before each commit `git fetch origin main`, rebase onto `origin/main`, push `HEAD:main`. Never force-push. No save version bump; new fields are optional and validated only when present. Allowed status values: `todo`, `done`, `verified`, `failed`, `blocked`.

Hash check: all layouts (`--layout X --seed demo --days 5`), `--journey --seeds 8`, `--meta --seeds 8` saved before Step 1 and compared with `cmp` after every step (no `--catering`, so identical).

## Design

- `cateringOffer` returns `second?: { dish, qty, pay }` on a pair day: `hashText(seed|cateringPair|day) % CATERING_PAIR_MODULUS === 0` and at least 2 candidates. Second dish = `(i + 1 + hash(seed|cateringDish2|day) % (n - 1)) % n`. Line amounts `CATERING_PAIR_QTY_MIN` 4 to `CATERING_PAIR_QTY_MAX` 7 (hashes `cateringQty`, `cateringQty2`). Bonus = sum of both lines' `round(qty x ref x CATERING_BONUS_PERCENT / 100)`.
- State: `CateringOrder.second?: { dish, qty, delivered, pay }`; `DayStats.catering.second?: { dish, qty, delivered }`. Events carry the line's dish. Filling order per tick: line 1, then line 2. Done only when both lines are full; the bonus is paid once.
- `nextCateringDay(state)` (pure): the first day after the state's day that is a catering day after the upgrade day; shown as a read-only Menu tab line.

## Steps

### Step 0: Docs and plan
- Status: `done`
- Progress: 2026-12-17: GAME_DESIGN 6.5, 9 and the changelog; this plan.

### Step 1: Sim and save
- Status: `done`
- Progress: 2026-12-17: `cateringOffer` pair branch, `nextCateringDay`, `setCatering`/`stepCatering`/`closeCatering` with the second line, constants, types, save validation; tests for pair selection, both lines fill, one line short = missed, bonus once, save round trip. 15 layouts, journey and meta (8 seeds) compared with `cmp` (baseline taken in the same worktree while Step 1 was being typed; none of these runs read the catering code).
- Files: `sim/catering.ts` and test, `constants.ts`, `types.ts`, `persist/save.ts` and test

### Step 2: Summary
- Status: `done`
- Progress: 2026-12-17: `DayStats.catering.second` copied into `DaySummary.catering` (not shared) with a test. Hash check after Steps 2 to 4 together (the sim is unchanged by them).
- Files: `sim/summary.ts`, test

### Step 3: UI
- Status: `done`
- Progress: 2026-12-17: `cateringView.ts` (card second line, chip "Catering 2 dishes 7/11" with a hover title that lists both, summary row "5/5 Fries + 2/6 Salad, done", `nextCateringText`), Menu tab card with Dish 1 / Dish 2 rows (pair) and the read-only "Next catering day: day N" line when no card is shown, tests. Browser check (`?layout=friesSaladLine&cheat=chain`, a pair on day 2) at 375, 1024 and 1280 px: no sideways scroll, card height identical before and after accepting (320 px at 1024, 266 px at 375), button 44 px, chip "Catering 2 dishes 0/12, due 17:19", no console errors. The "Next catering day" line was checked in the view test only (day 2 has an offer).
- Files: `ui/cateringView.ts` and test, `MenuPanel.tsx`, `OrdersStrip.tsx`, `DaySummary.tsx` if needed

### Step 4: Harness
- Status: `done`
- Progress: 2026-12-17: `canCater` is checked for both dishes (a pair with rice bowl or pumpkin soup is declined), both dishes' slowed lines run at the fastest interval, journey lines report two-dish orders and per-day `catering=5/5+6/6:done`. Hash check after Steps 2 to 4: 15 layouts, journey and meta (8 seeds) byte-identical (17 files, `cmp`).
- Files: `harness/player.ts` (`canCater` checks both dishes; declines rice bowl and pumpkin soup), tests

### Step 5: Measurement and final numbers
- Status: `todo`
- Targets (policy numbers of 2026-12-07 as baseline: completion 91%, share 2.7%, chain end screen 28 / 31): completion >= 80%; catering share >= 2.7%; chain end screen not later (median and max); mean reputation drop <= 0.1. One tuning round (pair quantities). `--catering` stays opt-in unless every target holds.

## Results

(filled in at Step 5)
