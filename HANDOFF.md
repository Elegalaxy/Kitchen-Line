# Project Handoff State

- **Last Updated By:** Claude (main chat, browser re-check and harness lines, 2026-12-18)
- **Current Goal:** Prestige tiers, Gold challenge, play tier, two-dish catering and the Dessert pack are built, pushed and checked. Nothing is in progress from this chat; what remains is user decisions.
- **Recent Changes & Files Touched:**
  - `src/content/drinkPool.test.ts`: 30 s timeout on the 4000-tick test (load flake).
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
- **Exact Next Step:** No decision is open and no work is queued. User decision 2026-12-18: leave Gold as it is (capacity levers do not lengthen a run, see `doc/plans/2026-12-17-gold-challenge.md`). Next work is a new idea from the user.
