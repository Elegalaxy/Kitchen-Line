# Project Handoff State

- **Last Updated By:** Claude (main chat, "later" backlog complete, 2026-12-28)
- **Current Goal:** The backlog the user picked on 2026-12-27 is built and pushed. Nothing is in progress and no decision is waiting.
- **Recent Changes & Files Touched:**
  - Tools: copy/paste (C/V), Inspector throughput, 30-day profit chart (`doc/plans/2026-12-28-tools.md`).
  - Offline progress (`src/sim/away.ts`): 15% of last day profit per 2 h away, max 8 h.
  - Flagship rent (`src/sim/overhead.ts`, `src/content/rent.ts`): $20 + $10 per expansion a night.
  - Dining room and waiters (`src/sim/dining.ts`, `src/ui/DiningPanel.tsx`): tables, plants, tips.
  - Branch managers, local tastes and menus (`src/sim/branches.ts`, `BranchesPanel.tsx`).
  - Plan and measurements: `doc/plans/2026-12-28-systems.md`. Rules: `doc/GAME_DESIGN.md`.
  - One-time introduction notes for the restaurant and chain systems (`src/ui/introNotes.ts`, key `kitchen-line.intro.v1`).
- **Active Decisions / Constraints:**
  - Away income is cash only; rent counts against goal profit; staff are waiters only; every branch has local tastes (user, 2026-12-28).
  - Balance pass 2026-12-28 (`doc/plans/2026-12-28-balance.md`, 20 seeds): restaurant end day 17, chain median 29 with none of away/dining/managers, 26 to 29 with any mix; no loss days.
  - Catering pairs, desserts, dining and managers stay opt-in for the scripted player.
  - Perf tests can fail under load; run them alone.
  - Work in a worktree; commit and push each finished piece.
- **Exact Next Step:** No work is queued. Not tried: touch gestures on a real device; the hidden-tab return path (tests only). Next work is a new idea from the user.
