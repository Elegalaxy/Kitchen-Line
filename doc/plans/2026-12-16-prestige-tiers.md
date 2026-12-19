# Prestige tiers

Status: built and measured (Steps 0 to 6 `done`, 2026-12-16); every target held with the first numbers, so `--meta` ranks up by default (`--no-prestige` turns it off). User approved the plan and all recommended defaults on 2026-12-16: Option A (tiers bought with FP and stored in the meta); the challenge is branch rent only (goal targets unchanged); unlocks are a 3rd house-rule slot at tier 1 and a 4th branch at tier 2; 3 tiers costing 40 / 60 / 80 FP; a confirm step before ranking up; no playing below your tier; the scripted meta player ranks up only with opt-in `--prestige` until the measurement passes. GAME_DESIGN 8.1 and 8.2 (and the changelog) are the source of the rules and numbers.

Goal: give franchise points something to buy after the perks run out (perks cost 114 FP in total, a run earns about 38). Runs at tier 0 (every run that never ranks up) are byte-identical.

Rules: one commit per step after `npm run typecheck`, `npm run lint`, `npx vitest run --exclude src/harness/perf.test.ts` (perf test alone after Steps 2 and 5). Before each commit: `git fetch origin main`, rebase onto `origin/main`, push `HEAD:main`. Never force-push. Allowed status values: `todo`, `done`, `verified`, `failed`, `blocked`. New `GameState`, `MetaState` and history fields are optional and validated only when present; no save version bump.

Hash check: `npm run sim -- --layout X --seed demo --days 5` for all layouts, plus `--journey --seeds 8` and `--meta --seeds 8`, saved before Step 1 and compared with `cmp` after every step (tier 0 and no `--prestige`: byte-identical).

## Design

| Tier | Name | Cost (FP) | Branch rent | FP earned | House-rule slots | Branch limit |
| --- | --- | --- | --- | --- | --- | --- |
| 0 | none | 0 | 100% | 100% | 2 | 3 |
| 1 | Bronze | 40 | 125% | 125% | 3 | 3 |
| 2 | Silver | 60 | 150% | 150% | 3 | 4 (4th opening fee $4,000) |
| 3 | Gold | 80 | 175% | 175% | 3 | 4 |

- Each tier includes the lower ones. Numbers live in `src/content/prestige.ts` (provisional); the fee in `BRANCH_OPEN_FEES`, the goal's "3 branches" in `CHAIN_GOAL_BRANCHES`.
- Ranking up (`rankUp(meta, defs)`) is a Franchise modal action between runs. Refused: "top tier reached", "needs N points", "finish a chain at tier N first" (the current tier must have a franchised run in the history). The tier is stored in `MetaState.prestige` and copied into `GameState.prestige` (only when above 0) at run start. There is no step down.
- Branch rent is `round(rent x rentPercent / 100)` cents. FP earned gains a 5th part, "Prestige bonus" = `floor(base x (pointsPercent - 100) / 100)`.

## Steps

### Step 0: Docs and plan
Status: `done`. GAME_DESIGN 8.1, 8.2 (new "Prestige tiers"), changelog; this file. No code.
- 2026-12-16: written.

### Step 1: Types, constants, content
Status: `done`. Types, `CHAIN_GOAL_BRANCHES`, fourth fee, `content/prestige.ts`, content tests.
- 2026-12-16: 15 layout outputs byte-identical; tests pass.

### Step 2: Sim
Status: `done`. `src/sim/prestige.ts`, rent/limit/slots/points/history/start wired, `prestige.test.ts`.
- 2026-12-16: layouts byte-identical; perf test alone passes; journey/meta cmp below.
- 2026-12-16: layouts, journey --seeds 8 and meta --seeds 8 byte-identical to the base (cmp); perf test alone passes.

### Step 3: Persist
Status: `done`. `persist/save.ts`, `persist/meta.ts` validate the optional fields (int 0..8); tests.
- 2026-12-16: tests pass.

### Step 4: UI
Status: `done`. Franchise modal Prestige section with confirm (`PrestigeConfirm.tsx`), rank-up chosen in the modal and bought first at franchise out (`session.franchiseOut` option `rankUp`), scaled rent and limit in the Branches tab, End screen Prestige row (tier 1 and up), top bar badge, tests.
- 2026-12-16: checked in the built-in browser at its default pane width (800 px) and at 375 wide with a hand-made tier-1 save injected into localStorage: top bar badge, end screen, Franchise modal Prestige section and confirm, Branches tab rent hint. Not viewed: 1280 and 1024 wide, tier 2 and 3 states, keyboard focus order.

### Step 5: Harness
Status: `done`. `--prestige` (needs `--meta`), `--runs` 2 to 5, `runMetaSeed` ranks up first when affordable and records tier and FP per run, `formatMetaPrestige`. `player.ts` has no hard-coded branch limit (it stops on the `branch limit` refusal); the `branchDay` array only has 3 initial slots and grows if a 4th branch opens.
- 2026-12-16: layouts, journey --seeds 8 and meta --seeds 8 byte-identical without the flag; perf test alone passes.

### Step 6: Measure and verdict
Status: `done`. Measured with the scripted player (20 seeds, 5 runs per seed, rent 125 / 150 / 175 as designed); no number changed. `--meta` now ranks up by default (`--no-prestige` for the old behaviour; the first two runs are identical either way, a first run is worth about 38 FP and Bronze costs 40).
- 2026-12-16: verdict below. `npm run build` passes.

## Results

Commands: `npm run sim -- --journey --meta --runs 5 --seeds 20` (baseline, no ranking up) and the same with `--prestige`. The scripted player ranks up first when affordable and then spends the rest as before (it never saves points for a tier), so after run 1 (38 FP, 3 left) and run 2 it buys perks, and ranks up when the carry-over plus the run's points reach the price: Bronze after run 2 for 10 of 20 seeds and after run 3 for the rest, Silver after run 4 for 14 of 20 seeds.

| Run | Seeds by tier | Chain end screen day, median (max): baseline | with prestige | FP earned, median: baseline | with prestige | Loss days |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 20 at tier 0 | 28 (31) | 28 (31) | 38 | 38 | 0 |
| 2 | 20 at tier 0 | 22 (24) | 22 (24) | 37 | 37 | 0 |
| 3 | 10 tier 0, 10 tier 1 | 22 (24) | 22 (26); tier 1 subset 22 (26), tier 0 subset 22 (23) | 37 | 39; tier 1 subset 45 | 0 |
| 4 | 20 tier 1 | 22 (24) | 23 (26) | 37 | 46 | 0 |
| 5 | 6 tier 1, 14 tier 2 | 22 (25) | 23 (26); tier 1 subset 22 (24), tier 2 subset 23 (26) | 37 | 54; tier 1 subset 46, tier 2 subset 57 | 0 |

The baseline columns come from the same formatter run once with ranking up off (a one-off script, because `--no-prestige` prints no tier block); its loss days are 0 in every run. Paired per seed (prestige minus baseline chain end screen day): run 3 mean +0.25 (min -1, max +3), run 4 mean +0.40 (0 to +2), run 5 mean +1.05 (0 to +2).

Targets: 20 of 20 seeds reach the chain end screen in every run: yes. A tier-1 run's median is 0 to +3 days against the same run number without prestige, max at most 35: yes (+0 in run 3, +1 in run 4, max 26). No new loss days: yes (0 in all runs). FP earned in a tier run at least the baseline run's: yes (45 to 57 against 37). The one-change fallback (rent 125 to 115) was not needed. The scripted player opened no 4th branch (br1 to br3 columns only; the chain end screen shows when the third branch and the goals are done), so the 4th-branch unlock is unmeasured. Rent at tier 1 costs about one chain day because the three branches pay rent plus 25% while the player also gives up the perks the rank-up price replaced.

Hash check: every `--layout X --seed demo --days 5` output, `--journey --seeds 8` and `--meta --seeds 8` (with `--no-prestige` after the default flip) are byte-identical to the base before this work.

## 4th branch for the scripted player (2026-12-17)

Question: at tier 2 and up (branch limit 4, 4th opening fee $4,000) does the scripted player gain from a 4th branch? Before this, it opened none: the run stops at the chain end screen, 1 to 2 days after the 3rd branch, and the 4th costs the kitchen's value plus the fee.

Policy (`--fourth-branch`, `PlayerOptions.fourthBranch`, opt-in, needs `--meta`): at prestige tier 2 and up, after the chain end screen the run goes on (at most 12 more days) and `branchPolicy` may open a 4th branch when the cash reserve is kept and its test day earns at least `BRANCH_MIN_EXPECTED` ($250); it stops once the 4th branch has played 5 nights. The chain goal stays 3 branches and `chainDay` is recorded on the day the end screen first shows, so it cannot move. Tier 0 and 1 runs are unchanged. Output: `formatMetaPrestige` prints a "4th branch" line per tier 2+ block.

Measured: `npm run sim -- --journey --meta --runs 5 --seeds 20` (default flags) before and with `--fourth-branch`. Only run 5 has tier 2 seeds (14 of 20: 6 at tier 1, none at tier 3).

| | Before | With `--fourth-branch` |
| --- | --- | --- |
| Run 5 chain end screen day, all seeds | 23 (max 26) | 23 (max 26) |
| Run 5 tier 2 seeds, chain end screen day | 23 (max 26) | 23 (max 26) |
| 20 of 20 seeds reach the chain end screen | yes | yes |
| Loss days (run 5, flagship plus branch nets) | 0 | 0 |
| FP earned, run 5 median: all / tier 2 | 54 / 57 | 52 / 55 |
| 4th branch opened (tier 2 seeds) | 0 of 14 | 14 of 14, median day 27 (4 days after the chain end screen) |
| 4th branch nightly net after rent | - | median $255.04, min $92.28 (473 nights) |
| 4th branch rent (150%) | - | median $165.00 |
| 4th branch opening cost (kitchen value + $4,000 fee) | - | median $5,713.00, payback 22.4 nights |

Gold (tier 3): not measurable. `--runs` stops at 5 and Silver is bought after run 4 at the earliest (the first run earns about 38 FP, Gold needs 80 more after Silver), so no seed reaches tier 3 within 5 runs.

Verdict: every 4th-branch night is positive after the 150% rent (min $92), but it pays back only after about 22 nights, longer than the 12-day window the policy plays, and the extra days cost 2 FP (the speed part loses a point a day, the earnings part gains less). So within a run the 4th branch is not worth opening for the scripted player; the policy stays OFF by default and the option only exists to measure it. GAME_DESIGN 8.2 notes this. Hash check: every `--layout X --seed demo --days 5` (15 layouts), `--journey --seeds 8` and `--meta --seeds 8 --no-prestige` are byte-identical to the base (cmp, 17 of 17).

## 4th branch fee lowered to $2,000 (2026-12-19, user decision)

Same command (`--meta --runs 5 --seeds 20 --fourth-branch`): opened by 18 of 18 tier 2 seeds, median day 24, nightly net after rent median $267.18 (min $88.05), opening cost median $3,713, payback 13.9 nights (was 22.4). `--fourth-branch` stays opt-in for the scripted player.
