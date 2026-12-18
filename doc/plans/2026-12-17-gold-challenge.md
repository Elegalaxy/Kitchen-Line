# Gold challenge: impatient regulars

Status: built and measured (Steps 0 to 4 `done`, 2026-12-17). The -20% was kept (user-approved number); the measured effect is smaller than the target, see Results. User approved the recommended defaults on 2026-12-17 and explicitly reversed the 2026-12-16 decision "the challenge is branch rent only": Gold (prestige tier 3, 175% rent) also gets Option A, impatient regulars: customer patience -20%. GAME_DESIGN 8.2 (Prestige tiers) and the changelog are the source of the rules and numbers.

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
Status: `done`. `startTierMeta`, flag, header and prestige block; tests (args, franchise). Needs `--meta`: the meta starts with prestige N and a synthetic history entry at tier N so `rankUp` stays valid.

### Step 3: UI
Status: `done`. Browser check not done (the built-in pane timed out); render tests cover the markup. Franchise modal Prestige section and `PrestigeConfirm`: key-value row "Customer patience -20%" at Gold; end screen Prestige row; top bar badge tooltip.

### Step 4: Measure
Status: `done` (targets partly missed, see Results). `npm run sim -- --journey --meta --runs 3 --start-tier 3 --seeds 20` with `patienceDelta` 0 (local, uncommitted) against -20. Targets: 20/20 reach the chain end screen; chain end screen median +1 to +3 days against Gold rent-only; max <= 35; 0 loss days. One tuning round allowed (-20 to -15).

## Results
Command: `npm run sim -- --journey --meta --runs 3 --start-tier 3 --seeds 20` (every run at Gold, 20 seeds, snapshots of the tree so the sims did not disturb edits). A = `patienceDelta` 0 (rent only, local edit, not committed), B = -20, C = -15 (the one allowed tuning round).

| Run | A (rent only): chain end screen day median (max) | B (-20): median (max) | C (-15): median (max) | Loss days A / B / C | FP median A / B / C |
| --- | --- | --- | --- | --- | --- |
| 1 | 31 (34) | 30 (40) | 31 (40) | 0 / 0 / 0 | 66 / 66 / 66 |
| 2 | 24 (31) | 25 (34) | 24 (30) | 0 / 0 / 0 | 66 / 68 / 68 |
| 3 | 24 (28) | 24 (27) | 24 (27) | 0 / 0 / 0 | 66 / 66 / 66 |

Restaurant end screen day is 17 / 13 / 13 in all three. 20/20 seeds reach the chain end screen in every run and variant, and there are no loss days.

Verdict: the targets "median +1 to +3 days over Gold rent-only" and "max <= 35" are NOT met. The effect of -20% is within noise (median -1, +1, 0 days; the run 1 maximum 40 comes from one seed, journey-9, where the scripted player opens a 4th branch (br4 day 39) in B and C but not in A, an artefact of the player's branch policy, not of patience), and -15 is no different. The scripted player's pantry-throttled lines rarely lose customers to patience, so patience is a weak lever for it; a human who runs a flooded line would feel it more. Left at -20 as the user decided; a stronger number (-30 or more) is an open tuning question and was not tried (one round allowed). Lost-patience customers per restaurant day is not printed by the harness and was not measured.

## Trial of -30 (2026-12-18, user request)
Same command, -30 and a fresh -20 control run side by side. Runs 1 / 2 / 3, 20 seeds each.

| Measure | -20 | -30 |
| --- | --- | --- |
| Chain end screen day, median | 30 / 25 / 24 | 30 / 24 / 24 |
| Chain end screen day, max | 40 / 34 / 27 | 40 / 34 / 27 |
| Lost to patience a restaurant day | 6.8 / 6.8 / 7.2 | 7.8 / 7.7 / 8.2 |
| Lost to a full queue a restaurant day | 4.6 / 4.8 / 5.1 | 3.8 / 3.9 / 4.3 |
| Lost, all reasons | 12.7 / 11.6 / 12.3 | 12.9 / 11.6 / 12.5 |
| Loss days | 0 / 0 / 0 | 0 / 0 / 0 |

Result: -30 moves losses from "queue full" to "patience" and leaves the total and the days unchanged, so the targets are still not met. User decision 2026-12-18: keep -20. A patience cut alone cannot make Gold harder for this player, because customers who leave sooner free queue places for others.

## Re-measure after ready dishes pass a full queue (2026-12-18)

Same command at -20, after the 6.2 rule change (doc/plans/2026-12-18-queue-study.md). Runs 1 / 2 / 3.

| Measure | Before | After |
| --- | --- | --- |
| Chain end screen day, median | 30 / 25 / 24 | 29 / 23 / 23 |
| Chain end screen day, max | 40 / 34 / 27 | 34 / 26 / 25 |
| Lost to patience a restaurant day | 6.8 / 6.8 / 7.2 | 6.9 / 6.7 / 7.2 |
| Lost to a full queue a restaurant day | 4.6 / 4.8 / 5.1 | 2.6 / 2.6 / 3.1 |
| Loss days | 0 / 0 / 0 | 0 / 0 / 0 |

Gold got a little easier (median 1 to 2 days sooner).

## What-if: capacity levers (2026-12-18, measurement only)

`--meta --runs 2 --start-tier 3 --seeds 20`, restaurant tier changed by a temporary probe. Runs 1 / 2.

| Variant | Chain end screen, median day | Lost a restaurant day, all reasons | Loss days |
| --- | --- | --- | --- |
| Today | 29 / 23 | 10.8 / 9.3 | 0 |
| Queue 4 places shorter | 30 / 23 | 12.4 / 11.1 | 0 |
| Queue 7 places shorter | 30 / 24 | 17.3 / 15.3 | 0 |
| Arrivals +25% | 26 / 20 | 21.1 / 19.7 | 0 |

No capacity lever makes the run noticeably longer; more arrivals makes it shorter. A shorter queue would only be felt as more turned-away customers.
