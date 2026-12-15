# Project Handoff State

- **Last Updated By:** Claude (implementer, prestige tiers, 2026-12-16)
- **Current Goal:** Prestige tiers are built and measured (plan `doc/plans/2026-12-16-prestige-tiers.md`, Steps 0 to 6 `done`). Remaining work is the user's call on the open items below.
- **Recent Changes & Files Touched:**
  - Sim: `src/sim/prestige.ts` (tier helpers, `rankUp`), wired into `nights.ts` (scaled branch rent), `branches.ts` (branch limit, profitable check), `franchise.ts` (rule slots, `franchisePoints(state, defs)` with the 5th "Prestige bonus" part, history tier, `GameState.prestige` at run start), `commands.ts`. Numbers in `src/content/prestige.ts` (Bronze / Silver / Gold: 40 / 60 / 80 FP, rent and FP +25 / +50 / +75%, 3rd rule slot from tier 1, 4th branch from tier 2), `CHAIN_GOAL_BRANCHES` = 3 and a 4th open fee in `constants.ts`.
  - Persist: optional `prestige` (int 0 to 8) in the save, the meta and meta history; no version bump.
  - UI: Franchise modal "Prestige" section with `PrestigeConfirm.tsx` (rank-up is chosen in the modal and bought first at franchise out via `session.franchiseOut(..., { rankUp })`), Branches tab scaled rent and "Rent +25% (prestige Bronze)", end screen Prestige row (tier 1 and up), top bar badge "★ Bronze".
  - Harness: `--meta` ranks up by default (`--no-prestige` to switch off), `--runs` 2 to 5, per-run tier and FP block (`formatMetaPrestige`).
  - Docs: GAME_DESIGN 8.1, 8.2 (Prestige tiers), changelog.
- **Active Decisions / Constraints:**
  - Measured (20 seeds, 5 runs): all targets held with the first numbers, no number changed. A tier 1 run finishes the chain 0 to +1 day later than the same run without prestige; no loss days. Details in the plan's Results section.
  - Scripted player opens no 4th branch before the chain end screen, so the tier 2 unlock is unmeasured. It never saves points for a tier.
  - Tier 0 runs, `--meta --no-prestige` and the layout/journey outputs are byte-identical to before. Older builds cannot read saves or meta with the new fields.
  - Still open from the oven work (unchanged): the user decides on pizza share (`--pizza` stays opt-in; options in `doc/plans/2026-12-07-oven-followups.md`).
  - Work in a worktree; commit and push each finished piece. Perf tests (`src/harness/perf.test.ts`) fail on a loaded machine; run them alone.
- **Exact Next Step:** The user decides (a) whether the tier prices and percents feel right once played, (b) the pizza question above. Possible follow-ups: a dev cheat to start in a given tier, a Gold tier challenge beyond rent, a player policy that opens the 4th branch.
