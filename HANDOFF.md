# Project Handoff State

- **Last Updated By:** Claude (boiler hint and waste warnings, 2026-12-30)
- **Current Goal:** Nothing is in progress and no decision is waiting.
- **Recent Changes & Files Touched:**
  - Day summary suggests a second boiler when the only one was 90%+ busy and pasta was lost; the counts are kept in the browser for a reload (`src/ui/boilerMemory.ts`).
  - Dishes that spoil on the pass are recorded in `DayStats.shelfByItem`: the merger warning ignores them and the summary says more was made than sold.
  - Phone and touch: "<building> details" button under the grid jumps to the Inspector (`src/ui/BuildControls.tsx`).
  - Compact Menu tab: details and recipe open from the dish name (`src/ui/MenuPanel.tsx`, `styles.css`).
  - UI check of all tabs and dialogs at phone and desktop widths; layer-rules test timeout now 30 s.
  - Earlier: pasta line, tools, offline progress, rent, dining, branch managers (`doc/plans/2026-12-28-*.md`; rules in `doc/GAME_DESIGN.md`).
- **Active Decisions / Constraints:**
  - Away income is cash only; rent counts against goal profit; staff are waiters only; every branch has local tastes (user, 2026-12-28).
  - Balance pass 2026-12-28 (`doc/plans/2026-12-28-balance.md`, 20 seeds): restaurant end day 17, chain median 29 with none of away/dining/managers, 26 to 29 with any mix; no loss days.
  - Catering pairs, desserts, dining, managers and pasta stay opt-in for the scripted player.
  - With `--pasta`: chain median 30 (29 without); one boiler slightly limits mac and cheese and catering (pasta plan, 2026-12-29); unchanged, players can build two.
  - Perf and long tests can fail when this PC is slow; run them alone. Do not pipe test output through `grep` in a chain that pushes: it hides failures.
  - Work in a worktree; commit and push each finished piece.
- **Exact Next Step:** No work is queued. Not tried: touch gestures on a real device; the hidden-tab return path (tests only). Next work is new content (another food line or restaurant system): it needs the user's direction, then a plan.
