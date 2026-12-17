# Gold challenge: impatient regulars

Status: in progress (see each step). User approved the recommended defaults on 2026-12-17 and explicitly reversed the 2026-12-16 decision "the challenge is branch rent only": Gold (prestige tier 3, 175% rent) also gets Option A, impatient regulars: customer patience -20%. GAME_DESIGN 8.2 (Prestige tiers) and the changelog are the source of the rules and numbers.

Goal: Gold had a challenge only through rent; this adds a play-time challenge. Runs at tiers 0 to 2 are byte-identical.

Rules: one commit per step after `npm run typecheck`, `npm run lint`, `npx vitest run --exclude src/harness/perf.test.ts` (perf test alone after sim steps). Before each commit: `git fetch origin main`, rebase onto `origin/main`, push `HEAD:main`. Never force-push. Statuses: `todo`, `done`, `verified`, `failed`, `blocked`. No save version bump; `patienceDelta` is an optional content field.

Hash check: every `--layout X --seed demo --days 5`, `--journey --seeds 8`, `--meta --seeds 8`, `--meta --runs 5 --seeds 8` saved before Step 1 and compared with `cmp` after every step. Runs that never reach Gold must be byte-identical (the 5-run meta ranks up to Silver at most with 8 seeds).

## Design

- `PrestigeTierDef.patienceDelta?: number` (Gold -20). `patienceDeltaOf(source, defs)` in `sim/prestige.ts` (0 when absent). `drawCustomer` (sim/customers.ts) scales the drawn patience by `effects.patiencePercent + patienceDeltaOf(state, defs)`; `scalePercent` runs after `nextInt`, so the draw order is unchanged. Critics (`makeCritic`) are not touched.
- Branch test days copy the flagship state, so Gold branches see the delta too.

## Steps

### Step 0: Docs and plan
Status: `done`. GAME_DESIGN 8.2 Prestige tiers (Patience column, challenge bullet), changelog; this file.
- 2026-12-17: written.

### Step 1: Sim and content
Status: `done`. types, content, `patienceDeltaOf`, customers, tests (prestige.test.ts, customers.test.ts).
- 2026-12-17: sim and content tests pass; 15 layouts, `--journey --seeds 8`, `--meta --seeds 8` and `--meta --runs 5 --seeds 8` byte-identical to the base (cmp; no 8-seed run reaches Gold).

### Step 2: Harness `--start-tier N`
Status: `todo`. Needs `--meta`: the meta starts with prestige N and a synthetic history entry at tier N so `rankUp` stays valid.

### Step 3: UI
Status: `todo`. Franchise modal Prestige section and `PrestigeConfirm`: key-value row "Customer patience -20%" at Gold; end screen Prestige row; top bar badge tooltip.

### Step 4: Measure
Status: `todo`. `npm run sim -- --journey --meta --runs 3 --start-tier 3 --seeds 20` with `patienceDelta` 0 (local, uncommitted) against -20. Targets: 20/20 reach the chain end screen; chain end screen median +1 to +3 days against Gold rent-only; max <= 35; 0 loss days. One tuning round allowed (-20 to -15).

## Results
(Step 4.)
