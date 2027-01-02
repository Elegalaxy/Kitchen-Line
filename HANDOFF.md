# Project Handoff State

- **Last Updated By:** Claude (implementer, branch `regulars`, 2027-01-02)
- **Current Goal:** Regulars (GAME_DESIGN 6.8) is built, measured and pushed. No decision is waiting.
- **Recent Changes & Files Touched:**
  - Regulars: up to 5 named returning customers at the restaurant tier, hearts, tips, three optional goals (`src/sim/regulars.ts`, `src/content/regularNames.ts`, `src/sim/day.ts`, `customers.ts`, `goals.ts`, `src/persist/save.ts`).
  - UI: "Regulars" list on the Menu tab, marks on dishes and orders, day summary section, `?cheat=regulars` (`src/ui/regularsView.ts`, `RegularsSection.tsx`, `MenuPanel.tsx`, `OrdersStrip.tsx`, `DaySummary.tsx`, `GoalsPanel.tsx`).
  - Harness: a "regulars:" line in the journey table (`src/harness/player.ts`, `journey.ts`). Plan and results: `doc/plans/2027-01-02-regulars.md`.
  - Earlier: branch Retest button, sushi and pasta lines, offline progress, rent, dining, managers (`doc/plans/`; rules in `doc/GAME_DESIGN.md`).
- **Active Decisions / Constraints:**
  - Away income is cash only; rent counts against goal profit; staff are waiters only; every branch has local tastes (user, 2026-12-28).
  - Balance with regulars (2027-01-02, 20 seeds): restaurant end day 17, chain median 27 by default (29 before), 25 to 28 with away, dining and managers; tips $18.18 a restaurant day; no loss days.
  - Catering pairs, desserts, dining, managers, pasta and sushi stay opt-in for the scripted player.
  - With `--sushi`: chain median 29. With `--pizza-for-soup`: 26. `--pasta` not re-measured with regulars.
  - Regulars never leave for the scripted player (steady menu). If they feel automatic in play, raise `REGULAR_JOIN_FIVE_STARS` or lower `REGULAR_PATIENCE` first.
  - Customer budget rule stays (user, 2026-12-31): budget follows the first choice, so pricey lines raise "no match" losses when cheap dishes leave the menu.
  - Weak sushi branch night: the test day result stays until a refit or a Retest (2027-01-01).
  - Perf and long tests can fail when this PC is slow; run them alone. Do not pipe test output through `grep` in a chain that pushes: it hides failures.
  - Work in a worktree; commit and push each finished piece.
- **Exact Next Step:** No work is queued. Not tried: touch gestures on a real device; the hidden-tab return path (tests only). Next work is a new idea from the user.
