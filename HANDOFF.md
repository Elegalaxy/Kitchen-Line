# Project Handoff State

- **Last Updated By:** Claude (main chat, joined-lines hint, 2026-12-22)
- **Current Goal:** Prestige tiers, Gold challenge, play tier, two-dish catering and the Dessert pack are built, pushed and checked. Nothing is in progress from this chat and no decision is waiting.
- **Recent Changes & Files Touched:**
  - Desserts: `DESSERT_PERCENT` 100 (`src/sim/constants.ts`, GAME_DESIGN changelog 2026-12-20).
  - `src/harness/player.ts`: the ice cream line merges into the salad corner. 20 seeds with `--dessert`: sold a day 4 to 22, melted 17.5 to 1.0.
  - `src/harness/journey.ts`: add-ons line is labelled "drinks, sides, desserts"; new "customers lost a restaurant day" line (patience / no match / queue full). Both change the journey text, not hashes, so old saved outputs no longer match byte for byte.
  - Browser-checked: two-dish catering card (375 and 1280 px), "Next catering day" line, PRO marker on all four pro stations, Freezer and Desserts menu, play-tier selector. No console errors.
- **Active Decisions / Constraints:**
  - Catering pairs and desserts stay opt-in for the scripted player (`--catering`, `--dessert`).
  - Gold patience -20% did not measurably slow the scripted player (targets missed, plan `doc/plans/2026-12-17-gold-challenge.md`).
  - Trial of Gold -30% (2026-12-18): no change in days or total customers lost (losses move from queue full to patience). User decision 2026-12-18: keep -20; rent is the real Gold challenge.
  - 4th branch opening fee is $2,000 (user decision 2026-12-19; payback about 14 nights). `--fourth-branch` stays opt-in for the scripted player.
  - A full queue still admits a customer whose dish is ready (user decision 2026-12-18). 20 seeds, lost a restaurant day: 3.5 queue full, 5.2 patience, 1.5 no match (study `doc/plans/2026-12-18-queue-study.md`).
  - Perf tests can fail under load; run them alone.
  - Work in a worktree; commit and push each finished piece. Implementers in parallel only under the machine-wide "Parallel agents" rule.
- **Exact Next Step:** No work is queued. Added: a hint when food spoils and its line joins another on a belt without a merger (`src/ui/sideLoad.ts`; day summary and the Inspector "Why" row). It reads the layout only, so it is a likely cause, not proof. Between services the belt is also marked "!" on the grid, and the grid help text now has touch wording. Cursor's UI work is on origin/main.
