# Prestige tiers

Status: in progress (Step 0 `done`, 2026-12-16). User approved the plan and all recommended defaults on 2026-12-16: Option A (tiers bought with FP and stored in the meta); the challenge is branch rent only (goal targets unchanged); unlocks are a 3rd house-rule slot at tier 1 and a 4th branch at tier 2; 3 tiers costing 40 / 60 / 80 FP; a confirm step before ranking up; no playing below your tier; the scripted meta player ranks up only with opt-in `--prestige` until the measurement passes. GAME_DESIGN 8.1 and 8.2 (and the changelog) are the source of the rules and numbers.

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
- 2026-12-16: checked in the built-in browser at 1280 (desktop pane) and 375 wide with a hand-made tier-1 save injected into localStorage: top bar badge, end screen, Franchise modal Prestige section and confirm, Branches tab rent hint. Not viewed: 1024 wide, tier 2 and 3 states, keyboard focus order.

### Step 5: Harness
Status: `done`. `--prestige` (needs `--meta`), `--runs` 2 to 5, `runMetaSeed` ranks up first when affordable and records tier and FP per run, `formatMetaPrestige`. `player.ts` has no hard-coded branch limit (it stops on the `branch limit` refusal); the `branchDay` array only has 3 initial slots and grows if a 4th branch opens.
- 2026-12-16: layouts, journey --seeds 8 and meta --seeds 8 byte-identical without the flag; perf test alone passes.

### Step 6: Measure and verdict
Status: `todo`.

## Results

(Step 6.)
