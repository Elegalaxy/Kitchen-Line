# Rule perks ("House rules")

Status: built (Steps 1 to 8 `done`, 2026-12-01). Cold room now also delays the pass drop and Trendsetter now pays a price bonus (user decisions, sections below); both meet the limits. Approved by the user "as recommended" on 2026-12-01. It replaces the franchise plan's "starting-state perks only, no rule perks"; prestige tiers stay [later]. GAME_DESIGN 8.2 "House rules" is the source of the rules and numbers.

Goal: franchise points can buy rule perks. Owned rules are permanent; at most `RULE_SLOTS` = 2 are on in a run, chosen at franchise out, fixed for the run, saved in `GameState.rules`. A run without rules is byte-identical (11 layouts, `--journey`, `--meta` with the default spend policy).

Rules: one commit per step after `npm run typecheck`, `npm run lint`, `npx vitest run --exclude src/harness/perf.test.ts` (perf test run alone after sim steps and at the end). Before each commit: `git fetch origin main`, rebase onto `origin/main`, push `HEAD:main`. Never force-push. Allowed status values: `todo`, `done`, `verified`, `failed`, `blocked`.

Working folder: `D:\Coding\project\Kitchen-Line-worktrees\rule-perks`.

## Design

| Rule (id) | Effect (neutral = today) | Levels / FP | Touches |
| --- | --- | --- | --- |
| Cold room (`coldRoom`) | spoiling items last +50% per level: `round(spoilTicks x (100 + 50L) / 100)`; `PASS_DROP_AGE_TICKS` stretched the same way (added after the first measurement) | 2: 8 / 8 | `isSpoiled`, `removeSpoiled` (`sim/spoil.ts`) |
| Night shelf (`nightShelf`) | overnight cleanup skips pass shelves; kept dishes keep `bornTick` | 1: 8 | `clearOvernight` (`sim/spoil.ts`) |
| Fixed-price supplier (`supplier`) | every ingredient costs `round(base x 90 / 100)`; season cost percents ignored | 1: 8 | `itemCost` (`sim/season.ts`) |
| Trendsetter (`trendsetter`) | trend dish weight x3 instead of x2 | 1: 8 | `drawCustomer` (`sim/customers.ts`) |
| Press pass (`pressPass`) | critic patience 360 (not 240); a served critic counts 15x (not 10); a lost critic stays 3x; write-up: a served critic with 4+ stars makes every sale the next day pay +30% (section "Press pass: write-up") | 1: 8 | `makeCritic`, `submitRating` |

- `GameState.rules?: Record<string, number>` (perk id to level), set by `applyFranchiseStart` only when non-empty. No command changes it. No rule draws RNG or changes the draw order.
- `sim/rules.ts`: `ruleEffects(state, defs)` returns `{ spoilPercent, keepPassShelf, fixedPantryPercent, trendFactor, criticPatience, criticWeight }`, neutral values from the constants, unknown ids ignored.
- `MetaState.activeRules?: string[]`; absent: the owned rule perks in defs order, first `RULE_SLOTS`. No meta version bump.
- Branches: `BranchContext.rules?`; the test day uses the flagship's rules; `nights.ts` unchanged.
- Starter kit and blueprints unchanged.
- `state.tick` only advances in the service tick (`sim/tick.ts`), so dishes kept overnight age only during service.

## Harness

`--rule <id>`: from run 2 give the rule free at top level and switch it on, on top of the default spend. `--rule-compare`: run 1 once per seed, then run 2 for the baseline and each rule on the same run-2 seed, plus Cold room with Night shelf. Per variant: median restaurant day, median chain day, run-2 FP and the rule's own metric.

Limits (20 seeds). Too strong: one rule makes the chain median 4 or more days faster, a pair 6 or more, or one rule beats another on every metric. Too weak: under 1 day and under 1 FP change and the own metric moves less than its target (Cold room spoiled waste -25%; Night shelf overnight waste -40%; Supplier ingredient cost -8%; Trendsetter trend dishes +30%; Press pass lost critics halved). At most one tuning round, doc first.

## Steps

### Step 1: Docs
- Status: `done`
- Progress: 2026-12-01: GAME_DESIGN 4, 7, 8, 8.2 (new "House rules"), 9, 10, 12, 14; this plan. No code.
- Files: `doc/GAME_DESIGN.md`, this plan

### Step 2: Types and content
- Status: `done`
- Progress: 2026-12-01: `RuleKind`, `PerkDef.effect.rule`, `GameState.rules`, `MetaState.activeRules`, `RULE_*` constants, `sim/rules.ts` (+ tests), five rule perks; the modal hides rule perks until Step 6 and the harness spend orders do not name them. 11 layouts, `--journey --seeds 8` and `--meta --seeds 8` byte-identical.
- Files: `sim/types.ts`, `sim/constants.ts`, new `sim/rules.ts` (+ test), `content/perks.ts`, `sim/franchise.ts` (perk totals ignore rule perks). Rule perks are hidden from the modal and the harness spend until their steps.

### Step 3: Sim consumers
- Status: `done`
- Progress: 2026-12-01: `spoil.ts` (Cold room once per spoil pass; `clearOvernight` now takes `defs` and keeps pass shelves with Night shelf), `season.ts` `itemCost` (Supplier; `SeasonView` has `rules`), `customers.ts` (trend factor), `critic.ts` and `reviews.ts` (Press pass); `sim/ruleHooks.test.ts`. Without rules byte-identical (11 layouts, journey 8, meta 8); perf test passes.
- Files: `sim/spoil.ts`, `season.ts`, `customers.ts`, `critic.ts`, `reviews.ts`; one test per rule with a no-rules control.

### Step 4: Meta, run start, save, branches
- Status: `done`
- Progress: 2026-12-01: `activeRulesOf`, `chooseRules`, `applyFranchiseStart` sets `rules` only when one is on; save and meta validation; unknown rule ids dropped; `BranchContext.rules`; `ui/ruleRun.test.ts` (starting-perk run hash pinned from 6954a01, round trips, undo, branch test day). Byte-identical (11 layouts, journey 8, meta 8); perf test passes.
- Files: `sim/franchise.ts` (`activeRulesOf`, `chooseRules`), `persist/save.ts`, `persist/meta.ts`, `ui/metaPersistence.ts`, `sim/branches.ts`.

### Step 5: Harness and measurements
- Status: `done`
- Progress: 2026-12-01: `--rule`, `--rule-compare` (+ tests); `DayLog` gains sales, ingredient cost and the waste counts. Without the new flags the output is byte-identical (11 layouts, journey 8, meta 8). 20-seed table below; no number tuned (see "Verdicts").
- Files: `harness/franchise.ts`, `args.ts`, `cli.ts`, `player.ts` (+ tests)

#### 20 seeds, run 2 (`npm run sim -- --rule-compare --seeds 20`)

Medians over 20 seeds (every variant reached the chain end screen on all 20); rules free at top level on top of the default spend; same run-2 seed per row.

| variant | restaurant day | chain day (mean) | FP | own metric (baseline) |
| --- | --- | --- | --- | --- |
| baseline | 13 | 23 (23.5) | 36 | - |
| Cold room 2 | 13 | 23 (23.5) | 36 | spoiled in service per day 67.74 (69.62), -3% |
| Night shelf | 13 | 23 (23.5) | 37 | left at close per day 3.82 (16.01), -76% |
| Supplier | 13 | 22 (22.9) | 36 | ingredient cost 22.2% of sales (24.4%), -9% |
| Trendsetter | 14 | 27 (27.0) | 37 | trend dishes served per day 44.55 (39.29), +13% |
| Press pass | 13 | 23 (23.8) | 37 | critics lost per run 0.00 (0.00); final reputation 3.86 (3.84) |
| Cold room + Night shelf | 13 | 23 (23.2) | 36 | spoiled in service 78.66 (69.62), +13%; left at close 3.85 (16.01), -76% |

| per variant | spoiled in service / day | left at close / day | cost % of sales | trend served / day | critics / run | final rep |
| --- | --- | --- | --- | --- | --- | --- |
| baseline | 69.62 | 16.01 | 24.4 | 39.29 | 3.55 | 3.84 |
| Cold room 2 | 67.74 | 17.89 | 24.4 | 39.29 | 3.55 | 3.84 |
| Night shelf | 79.30 | 3.82 | 24.1 | 39.70 | 3.50 | 3.78 |
| Supplier | 69.88 | 16.11 | 22.2 | 39.32 | 3.50 | 3.86 |
| Trendsetter | 77.80 | 16.01 | 26.6 | 44.55 | 3.85 | 4.56 |
| Press pass | 69.60 | 16.01 | 24.4 | 39.44 | 3.55 | 3.86 |
| Cold room + Night shelf | 78.66 | 3.85 | 24.0 | 39.73 | 3.45 | 3.92 |

Metric definitions: "spoiled in service" is `wasteSpoiled - wasteOvernight` (age spoilage and pass drops), "left at close" is `wasteOvernight`.

#### Verdicts

- Too strong: none. No rule is more than 1 day faster, the pair is not faster, and no rule beats another on days and FP together.
- Cold room is **too weak** (days and FP unchanged, spoiled waste -3% against a -25% target). **Not tuned:** a 6-seed diagnostic with the shelf life raised without limit (1,000 levels) gave the same -2.4%, so no value of the rule's number can reach the target. Almost all of the scripted player's waste is the full-shelf pass drop (`PASS_DROP_AGE_TICKS`, unchanged by the approved plan). Open for a user decision.
- Night shelf meets its target (-76% left at close), but much of that food spoils or is dropped the next morning: both waste counts together fall only about 3% (85.6 to 83.1 per day).
- Supplier meets its target (-9% ingredient cost).
- Trendsetter is not "too weak" by the definition (days and FP move), but it misses its target (+13% against +30%) and the scripted player is 4 days **slower** to the chain with it (27 against 23). Cause found on 2026-12-02, section "Trendsetter diagnosis". Not tuned.
- Press pass: the scripted player lost no critic even without it, so "critics lost halved" cannot be measured; FP +1, days unchanged. Not tuned.

### Step 6: Franchise modal
- Status: `done`
- Progress: 2026-12-01: "House rules" section (rule slots row, the perk card markup plus a "Use in run N" toggle with `aria-pressed` and a ticked box, disabled reasons "Buy it first" / "Both slots in use: turn one off"), a "House rules on" confirm row, `session.franchiseOut` takes `activeRules` and calls `chooseRules`; one column up to 600 px. Browser check with Step 7.
- Files: `ui/franchiseView.ts`, `FranchiseModal.tsx`, `ruleView.ts`, `session.ts`, `styles.css`, `ui/ruleModal.test.ts`

### Step 7: In-run UI
- Status: `done`
- Progress: 2026-12-01: the "Run N" stat is a disclosure listing the rules when the run has any; trend, critic, shelf life (tile line and canvas stale cue), cost title and trend tag are rule-aware; with Supplier the season views list no ingredient prices ("Fixed by your supplier"). `Inspector.tsx` and `UpgradesPanel.tsx` needed no change (they already price through `itemCost` with the state). Dev-server check at 360, 375, 768 and 1280 px: Franchise modal (one column up to 600 px, 44 px buttons, no horizontal scroll, no card moves on toggle), franchise out wrote the chosen rules to save and meta; the Run stat has the same width with and without rules (53.9 / 53.9 / 65.5 / 56.9 px) and the top bar the same height (170 / 170 / 214 / 126 px); Enter opens the list; no console errors.
- Files: `ui/TopBar.tsx`, `trendView.ts`, `criticView.ts`, `tileInfo.ts`, `canvas/draw.ts`, `MenuPanel.tsx`, `seasonView.ts`, `ui/ruleUi.test.ts`

### Step 8: Wrap-up
- Status: `done`
- Progress: 2026-12-01: handoff replaced, measured numbers in GAME_DESIGN 8.2. At the end: 11 layouts, journey 8 and meta 8 byte-identical to the baselines taken before Step 2; perf test (run alone) and build pass.
- Files: `HANDOFF.md`, this plan, GAME_DESIGN numbers.

## Cold room: delayed pass drop (2026-12-01)

Status: done. User decision after the measurements above: Cold room also stretches the full-shelf pass drop age by its shelf-life percent (`passDropAge` in `sim/rules.ts`; 675 ticks at level 1, 900 at level 2). The immediate drop for a different dish waiting behind is unchanged. The tables above are from before this change.

Re-measured over 20 seeds (`--rule-compare --seeds 20`), same player and run-2 seeds. Rules without Cold room gave the same medians as before.

| Variant | restaurant | chain (mean) | FP | spoiled/day | at close/day | both/day | cost % | rep |
|---|---|---|---|---|---|---|---|---|
| Baseline | 13 | 23 (23.5) | 36 | 69.62 | 16.01 | 85.63 | 24.4 | 3.84 |
| Cold room 2 | 13 | 23 (23.0) | 37 | 26.53 | 39.60 | 66.13 | 22.0 | 4.30 |
| Cold room + Night shelf | 13 | 23 (22.8) | 37 | 34.19 | 25.01 | 59.20 | 21.5 | 4.30 |

- Cold room meets its target (spoiled in service -62%) and is not too strong: chain median unchanged, +1 FP, cost -2.4 points, reputation +0.46.
- Part of the saving moves to closing time (16 to 40 a day). Likely cause, not checked: a full shelf holds dishes and backs belts up for longer, so more is still around at close. With Night shelf, at close is 25 against 4 for Night shelf alone.
- Progress: 2026-12-01: built and measured; `ruleHooks.test.ts` covers the 450 / 675 / 900 tick ages. The harness rule-compare test timeout went from 120 s to 360 s (over 100 s on a loaded machine, with and without this change).

## Trendsetter diagnosis (2026-12-02)

Status: done; the user chose the price bonus (next section). 20 seeds, run 2, same seeds and spend as the rule comparison, with temporary switches (not committed) that limit the rule to the flagship or to branch test days.

| Variant | restaurant | chain median (mean) |
|---|---|---|
| No rule | 13 | 23 (23.5) |
| Trendsetter | 14 | 27 (27.0) |
| Trendsetter, flagship only | 14 | 25 (24.9) |
| Trendsetter, branch test days only | 13 | 24 (25.4) |
| No rule, player ignores trends | 14 | 25 (24.9) |
| Trendsetter, player ignores trends | 16 | 31 (31.1) |

- **Flagship.** Restaurant days up to the end screen: profit a day $480 to $428, served 129 to 118, turned away at a full queue 7.1 to 12.4, gave up waiting 5.0 to 6.9. Mean profit is lower on every trend dish's days (salad almost flat). Lines that are already at capacity serve no more (rice bowl 32.7 to 32.9 a day, pumpkin soup 30.6 to 31.0), so the extra orders wait, give up and fill the queue. On fries days more fries sell but profit falls (likely cheaper dishes replacing dearer ones, not isolated).
- **Branches.** Test days run under the rule. Five finished kitchens over 40 test days each: mean test profit $294 to $258 (-12%). In the journey, mean net per branch night after rent fell from $291 to $234.
- **Not the player.** Speeding up the trend line halves the damage; without it the rule costs 6 days instead of 4.
- The higher "final reputation" in the comparison table (4.56 against 3.84) is an end-of-run snapshot; the average over days is lower with the rule.
- So the rule is a penalty for any kitchen whose lines cannot take x3 demand. Changing only the factor cannot make it a clear gain.

## Trendsetter: price bonus (2026-12-02)

Status: done. User decision after the diagnosis: normal trend demand (x2) and each sale of the trend dish pays its menu price plus 20% (`RULE_TREND_BONUS_PERCENT`, `trendBonus` in `sim/trend.ts`). The customer's choice, budget and rating use the menu price. Branch test days include the bonus of their day's trend dish. This replaces the table row above and the harness own metric (now sales a day).

Re-measured over 20 seeds (`--rule-compare --seeds 20`):

| Variant | restaurant | chain (mean) | FP | sales/day | cost % | rep | issues |
|---|---|---|---|---|---|---|---|
| Baseline | 13 | 23 (23.5) | 36 | $601.43 | 24.4 | 3.84 | none |
| Trendsetter | 12 | 22 (21.9) | 37 | $638.15 (+6%) | 22.5 | 4.28 | none |

- Not too strong (1 day faster, +1 FP) and no longer a penalty. The other rules gave the same medians as before. The "soup sold 0" issue of the x3 version is gone.

## Press pass: write-up (2026-12-03)

Status: done. User decision: the scripted player lost no critic, so patience and weight changed nothing it could feel. Press pass keeps patience 360 and weight 15x and gains a write-up: when a served critic leaves 4 or more stars (`RULE_WRITEUP_MIN_STARS`), every sale the next day pays `RULE_WRITEUP_PERCENT` = 30% extra (`writeUpPay` in `rules.ts`, added to the Trendsetter bonus in `customers.ts`). A lost critic or 1 to 3 stars gives none. Restaurant tier, only with the rule on.

- Sim: `RuleEffects.writeUpPercent` (0 neutral); `GameState.writeUpDay?` is set to `day + 1` in `submitRating` (`reviews.ts`) and exists only after a write-up, so runs without the rule keep their hashes. An older value never matches again because the day only grows. Arrivals and RNG draws are untouched.
- Save: `writeUpDay` optional, integer >= 1.
- UI: rule text, top bar cue "Write-up: sales pay +30% today." on the bonus day, day summary line "Write-up: sales pay +30% tomorrow".
- Harness: own metric is sales/day plus write-ups per run.

### Measurement

20 seeds, `--rule-compare --seeds 20` (all variants reached the chain end screen 20/20; other rules gave the same medians as before):

| Variant | restaurant | chain (mean) | FP | sales/day | write-ups/run | rep | issues |
|---|---|---|---|---|---|---|---|
| Baseline | 13 | 23 (23.5) | 36 | $601.43 | - | 3.84 | none |
| Press pass, arrivals +25% (first try) | 13 | 23 (23.9) | 37 | $605.74 (+1%) | 3.55 | 3.94 | soup sold 0 (1 seed) |
| Press pass, arrivals +50% | 13 | 23 | 36 | $607.50 (+1%) | 3.55 | 3.60 | soup sold 0 (1 seed) |
| Press pass, sales +30% (final) | 13 | 23 (23.1) | 37 | $632.23 (+5%) | 3.50 | 3.68 | none |

- More arrivals did nothing: a kitchen at line capacity cannot serve extra customers (same cause as the Trendsetter x3 diagnosis). A price bonus is not capacity-limited. The final version meets the +5-8% target (low end), the chain day is not faster, and the "soup sold 0" flag is gone.

## Scripted player buys rules (2026-12-04)

Status: done (harness only; no sim, content or save change, no hash changed). Until now the rules were given free for measurement. `npm run sim -- --spend-compare` plays run 1 once per seed and then run 2 on the same seed and the same post-franchise state once per spend policy, so only the spend differs. A rule policy buys the starter kitchen first, then each wanted rule at its top level when every level is affordable (otherwise it skips it), at most 2 rules, switches them on (`chooseRules`), and spends the leftover the old way (seed money, good name, bigger stall). Nothing is free. The "best pair" is the two best single rules of the first pass (median chain day, then mean, then FP), computed, not fixed.

20 seeds (`--spend-compare --seeds 20`, all policies reached the chain end screen 20/20):

| Policy | restaurant | chain (mean) | FP | sales/day | rule pts | left | rules bought |
|---|---|---|---|---|---|---|---|
| Current (kit, seed money, good name) | 13 | 23 (23.5) | 36 | $601.43 | 0 | 2 | - |
| Kit + Cold room | 13 | 23 (23.6) | 37 | $599.70 | 20 | 3 | 20 of 20 |
| Kit + Night shelf | 13 | 23 (23.6) | 37 | $604.34 | 10 | 0 | 20 of 20 |
| Kit + Supplier | 13 | 23 (23.1) | 37 | $603.58 | 10 | 0 | 20 of 20 |
| Kit + Trendsetter | 12 | 22 (22.1) | 37 | $638.23 | 8 | 2 | 20 of 20 |
| Kit + Press pass | 13 | 23 (23.3) | 37 | $632.32 | 8 | 2 | 20 of 20 |
| Kit + Trendsetter + Press pass (two cheapest) | 12 | 22 (21.9) | 38 | $660.23 | 16 | 2 | 20 of 20 |
| Kit + Trendsetter + Supplier (best pair of the first pass) | 12 | 22 (22.1) | 37 | $631.88 | 18 | 1 | 20 of 20 |

- Verdict: the fastest policy is kit + Trendsetter + Press pass (chain day median 22, mean 21.9), and it beats the current policy (23, 23.5): one day sooner and sales +10%. Trendsetter alone also gets median 22.
- Both cheap rules (8 points each) are the only ones that pay back in days. Cold room (20 points) and Night shelf, Supplier (10 points each) cost the seed money they replace and land on the current median of 23 (Supplier's mean is 0.4 days better). So by the scripted player's measure the price of the cheap rules is right and Cold room is the one that is dear for what it gives.
- Every rule is affordable next to the kitchen with the typical 36 points; the 2-rule policies still leave 1 or 2 points.
- Issue lines: only "soup sold 0" for Night shelf in one seed.

## Cold room price (2026-12-04)

Status: done. User decision after the spend comparison above: Cold room level 2 costs 8 points instead of 12 (both levels 16 in total, was 20). Cost array `[8, 8]` in `content/perks.ts`; no sim number changed.

Re-measured with `--spend-compare --seeds 20`: kit + Cold room now gives chain day 23 (mean 23.4, was 23.6), FP 36, sales/day $600.09, 16 rule points and 2 left. It no longer loses to the current seed-money + good-name policy (23.5), but it still does not beat it for this player; the other rows are unchanged. Cold room's value is the spoilage cut (-62% in service), which the scripted player cannot turn into speed.

## Night shelf and Supplier price, and why Cold room leaves more food at close (2026-12-04)

Status: done. User decision ("go with ideas", after the spend comparison): Night shelf and Fixed-price supplier cost 8 franchise points instead of 10 (`content/perks.ts`; no sim number changed). With four rules at 8, the "two cheapest" spend policy now picks Night shelf + Supplier, so the pair that won the first comparison (Trendsetter + Press pass) is kept as a fixed "previous best" policy in `--spend-compare`.

Re-measured (`--spend-compare --seeds 20`, run 2): current 23 (23.5); kit + Night shelf 23 (23.7, $604.32); kit + Supplier 23 (23.1, $603.95); kit + Night shelf + Supplier 23 (23.3, $598.64); kit + Trendsetter + Press pass 22 (21.9, $660.23, still the fastest); other rows as before. The cheaper prices make the two rules free of cost against seed money but give no day gain for this player. One seed under kit + Night shelf still flags "soup sold 0 (on the menu)"; not investigated.

Cold room food left at close (reading of the code and the table, not measured by building): `clearOvernight` (`sim/spoil.ts`) bins everything still held at day end. Longer shelf life means food that used to expire during service is still alive at close. Spoiled in service fell by about 43 a day and left at close rose by about 24, so about 19 a day are really saved. No belt jam is needed to explain it.

## Rule choice by kitchen need (2026-12-04)

Status: done (harness only; no sim, content or save change, no hash changed). `--spend-compare` has a new policy "kit+best by need": per seed, `ruleNeeds` (`harness/franchise.ts`) scores every rule by what it would have earned in that seed's own run-1 restaurant days, in cents per day per franchise point of its total price, and `spendByNeed` hands the ranked list to `spendWithRules` (kit first, the two best affordable rules at top level, leftover the old way; ties by defs order). Scores:

- Cold room: food spoiled in service per day x mean raw pantry cost x 60% (`NEED_COLD_ROOM_SAVED`, the measured -62%).
- Night shelf: food left at close per day x mean raw pantry cost x 75% (`NEED_NIGHT_SHELF_SAVED`, the measured -76%).
- Supplier: ingredient cost per day x (100 - `RULE_SUPPLIER_PERCENT`)%.
- Trendsetter: trend dish units served per day x the dish's `refPrice` x `RULE_TREND_BONUS_PERCENT`%.
- Press pass: sales per day x `RULE_WRITEUP_PERCENT`% x (write-up days / restaurant days), a write-up day being a served critic with `RULE_WRITEUP_MIN_STARS` or more stars.

Approximations (the day stats have no per-item or per-dish money): wasted items are priced at the mean pantry cost of all raw items; trend sales use the dish's reference price, not the player's menu price; a write-up on the last day is counted though it would pay nothing. The need policy is in the verdict ranking; `bestPair` still uses single-rule policies only. A second layout was not run: the journey player has no layout option.

20 seeds (`--spend-compare --seeds 20`, all policies 20/20 at the chain end screen):

| Policy | restaurant | chain (mean) | FP | sales/day | rule pts | left | rules bought |
|---|---|---|---|---|---|---|---|
| Current | 13 | 23 (23.5) | 36 | $601.43 | 0 | 2 | - |
| Kit + Cold room | 13 | 23 (23.4) | 36 | $600.09 | 16 | 2 | 20 |
| Kit + Night shelf | 13 | 23 (23.7) | 37 | $604.32 | 8 | 2 | 20 |
| Kit + Supplier | 13 | 23 (23.1) | 37 | $603.95 | 8 | 2 | 20 |
| Kit + Trendsetter | 12 | 22 (22.1) | 37 | $638.23 | 8 | 2 | 20 |
| Kit + Press pass | 13 | 23 (23.3) | 37 | $632.32 | 8 | 2 | 20 |
| Kit + Night shelf + Supplier (cheapest) | 13 | 23 (23.3) | 37 | $598.64 | 16 | 2 | 20 + 20 |
| Kit + Trendsetter + Press pass (previous best) | 12 | 22 (21.9) | 38 | $660.23 | 16 | 2 | 20 + 20 |
| Kit + best by need | 12 | 22 (21.9) | 38 | $660.23 | 16 | 2 | Press pass 20, Trendsetter 20 |
| Kit + Trendsetter + Supplier (best pair of single rules) | 12 | 22 (22.1) | 38 | $632.08 | 16 | 2 | 20 + 20 |

- The need picks matched Trendsetter + Press pass in all 20 seeds (Trendsetter scored first in 15, Press pass in 5; the order does not matter). The need policy therefore plays the same runs as the previous best pair and ties it exactly (chain day 22, mean 21.9, sales $660.23). It beats the old best-pair-of-singles row (22.1) and the current policy (23.5).
- Scores were far apart: Trendsetter 403 to 533 and Press pass 191 to 578 cents per day per point, against Supplier 181 to 195, Cold room 123 to 184 and Night shelf 79 to 94. The ranking is the same whatever the 60% and 75% constants are (Cold room and Night shelf would need to be several times larger to enter the top two), so no constants were tuned.
- What it shows: the kitchen's own numbers point at the two price-bonus rules, so a player reading their kitchen's stats would reach the same choice that the brute-force comparison found. No open decision.
- Issue lines: only "soup sold 0 (on the menu)" for Night shelf in one seed, as before.

## Journey start layout (2026-12-05)

Status: done. `npm run sim -- --journey --start-layout friesLine|friesSaladLine` begins the scripted player with that layout built for free (cash stays the start cash; only these two fit, because the script's first line is the fries line). Smoke run, 3 seeds: chain day 30 from friesLine, 27 from friesSaladLine.

`--spend-compare --seeds 20 --start-layout friesSaladLine`: same picture as the empty start. Chain day median / mean: current 23 / 23.5, kit+trendsetter+pressPass 22 / 21.8 ($661.67 sales a day), kit+best by need 22 / 21.8 ($659.63). The need policy chose Trendsetter 20 times, Press pass 17 and Supplier 3 (instead of Press pass), so it still lands on the best pair. Run 2 starts from the starter kitchen anyway, so the start layout only changes run 1, which feeds the scores.

## Press pass stress test and browser check (2026-12-05)

Status: done. `--starve-critics` pauses the pantries from 300 ticks before each critic arrives to 450 after. `--meta --starve-critics --seeds 20`, run 2: without Press pass chain day median 24 (critic days 72, reputation change on a critic day median -1.76); with it 23 (70 days, -1.92). Every critic was still served (lost 0), but late, so reputation fell about 1.8 on a critic day either way; Press pass did not make it worse and still finished a day earlier. A stronger stress test would need a player that fails the critic's dish outright.

Browser check (dev server, desktop and 375 px): the write-up cue, the Trendsetter line and the run label show correctly, no horizontal overflow, the compact critic cue expands on tap. The journey start layout now applies to run 1 only (run 2 re-applied it and logged 380 "occupied" rejections). The "soup sold 0" flag was one day (journey-5, day 11, Night shelf), not systemic, cause not found. The earlier "doubled issues lines" was a misread.

Follow-up (2026-12-06, read from the code, no new run): a critic who is lost rates `CRITIC_LOST_STARS` with `CRITIC_LOST_WEIGHT` (3) whatever the rules are (`reviews.ts`), so Press pass's 15x weight only applies to a critic who was served. A harder stress test that makes critics leave unserved would therefore not separate Press pass from no rule; the real risk is a critic served late with few stars, which `--starve-critics` already produces (reputation -1.92 against -1.76, chain day still 23 against 24). CI for 3803e25, e643aa4 and f31f854 passed.

## Meta baseline with drinks and catering (2026-12-07)

Status: measurement only (no code, no number changed). The baseline above (`--rule-compare` run 2: restaurant day 13, chain day 23 (23.5), 36 FP) predates drinks (2026-12-06) and catering orders. Re-measured on main at the catering-player commit with `npm run sim -- --meta --seeds 20` (scripted player, 2 runs per seed, run 2 from the franchise starter kitchen and perks, drinks on). Default is `--no-catering`; `--catering` is the other setting (the smarter player of the catering plan, 2026-12-07). All 20 seeds reach the chain end screen in both runs and both settings; no loss days; no seed with negative money.

| Meta run | Measure | Plan baseline (no drinks) | Drinks, no catering (default) | Drinks, `--catering` |
| --- | --- | --- | --- | --- |
| Run 1 | restaurant end screen day (median / mean) | - | 17 / 16.6 | 16 / 16.2 |
| Run 1 | chain end screen day (median / mean / max) | - | 28 / 28.3 / 31 | 28 / 28.0 / 31 |
| Run 2 | restaurant end screen day (median / mean / max) | 13 | 13 / 12.9 / 14 | 12 / 12.5 / 14 |
| Run 2 | chain end screen day (median / mean / max) | 23 (23.5) | 22 / 22.4 / 24 | 21 / 21.9 / 28 |
| Run 1 | franchise points earned (median / min / max) | 36 (median) | 38 / 36 / 39 | 38 / 36 / 40 |
| Run 2 | drinks share of restaurant sales | - | 5.9% | 5.8% |
| Run 2 | catering: completion / share of restaurant sales | - | - | 92% / 2.6% (21 offers declined) |

Reading: drinks bring the run-2 chain day from a median of 23 to 22 (mean 23.5 to 22.4) and FP from 36 to 38. The smarter catering player is at most a day faster on top, with one run-2 seed (journey-19-run2) at day 28 against 24, caused by one weak first branch (branch luck, see the catering plan), not by missed orders. The rule-perk limits ("a rule makes the chain median 4 or more days faster") are relative to the baseline, which is now about a day shorter; `--rule-compare` was NOT re-run, so the per-rule table above still holds the pre-drinks numbers. A later rule change should take its baseline from this table or from a fresh `--rule-compare`.

