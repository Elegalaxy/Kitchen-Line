# Rule perks ("House rules")

Status: approved by the user "as recommended" on 2026-12-01. It replaces the franchise plan's "starting-state perks only, no rule perks"; prestige tiers stay [later]. GAME_DESIGN 8.2 "House rules" is the source of the rules and numbers.

Goal: franchise points can buy rule perks. Owned rules are permanent; at most `RULE_SLOTS` = 2 are on in a run, chosen at franchise out, fixed for the run, saved in `GameState.rules`. A run without rules is byte-identical (11 layouts, `--journey`, `--meta` with the default spend policy).

Rules: one commit per step after `npm run typecheck`, `npm run lint`, `npx vitest run --exclude src/harness/perf.test.ts` (perf test run alone after sim steps and at the end). Before each commit: `git fetch origin main`, rebase onto `origin/main`, push `HEAD:main`. Never force-push. Allowed status values: `todo`, `done`, `verified`, `failed`, `blocked`.

Working folder: `D:\Coding\project\Kitchen-Line-worktrees\rule-perks`.

## Design

| Rule (id) | Effect (neutral = today) | Levels / FP | Touches |
| --- | --- | --- | --- |
| Cold room (`coldRoom`) | spoiling items last +50% per level: `round(spoilTicks x (100 + 50L) / 100)`; `PASS_DROP_AGE_TICKS` unchanged | 2: 8 / 12 | `isSpoiled`, `removeSpoiled` (`sim/spoil.ts`) |
| Night shelf (`nightShelf`) | overnight cleanup skips pass shelves; kept dishes keep `bornTick` | 1: 10 | `clearOvernight` (`sim/spoil.ts`) |
| Fixed-price supplier (`supplier`) | every ingredient costs `round(base x 90 / 100)`; season cost percents ignored | 1: 10 | `itemCost` (`sim/season.ts`) |
| Trendsetter (`trendsetter`) | trend dish weight x3 instead of x2 | 1: 8 | `drawCustomer` (`sim/customers.ts`) |
| Press pass (`pressPass`) | critic patience 360 (not 240); a served critic counts 15x (not 10); a lost critic stays 3x | 1: 8 | `makeCritic`, `submitRating` |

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
- Status: `todo`
- Files: `harness/franchise.ts`, `args.ts`, `cli.ts` (+ tests); 20-seed table below.

### Step 6: Franchise modal
- Status: `todo`
- Files: `ui/franchiseView.ts`, `FranchiseModal.tsx`, `session.ts`, `styles.css` (+ tests)

### Step 7: In-run UI
- Status: `todo`
- Files: `ui/TopBar.tsx`, `trendView.ts`, `criticView.ts`, `tileInfo.ts`, `canvas/draw.ts`, `Inspector.tsx`, `MenuPanel.tsx`, `UpgradesPanel.tsx`, season view; browser check at 360, 375, 768 and 1280 px.

### Step 8: Wrap-up
- Status: `todo`
- Files: `HANDOFF.md`, this plan, GAME_DESIGN numbers.
