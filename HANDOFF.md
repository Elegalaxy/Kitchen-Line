# Project Handoff State

- **Last Updated By:** Claude (main chat, player tools and systems plan, 2026-12-28)
- **Current Goal:** Build the "later" backlog the user picked (2026-12-27): player tools (done), then offline progress, flagship rent, dining room and waiters, branch managers and local menus.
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
- **Exact Next Step:** Tools are on origin/main (copy/paste C/V, Inspector throughput, 30-day profit chart; plan `doc/plans/2026-12-28-tools.md`; checked in browser, touch gestures not tried on a real device). The plan for the four new systems was shown to the user and WAITS FOR APPROVAL; no code for it yet. Proposed: offline pays 25% of last day profit per 2 h, max 8 h; rent $20 + $10 per expansion; 6x4 dining room, waiters only, tips; managers $20 a night with local tastes and menus. Order: offline, rent, dining, managers.
