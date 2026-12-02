# Project Handoff State

- **Last Updated By:** Claude (implementer, Press pass write-up, 2026-12-03)
- **Current Goal:** Press pass rework: a served critic with 4+ stars gives +25% customer arrivals the next day (user decision 2026-12-03).
- **Recent Changes & Files Touched:**
  - Sim: `RULE_WRITEUP_PERCENT` / `RULE_WRITEUP_MIN_STARS` (`constants.ts`), `RuleEffects.writeUpPercent` and `writeUpBonus` (`rules.ts`), optional `GameState.writeUpDay` (`types.ts`) set in `submitRating` (`reviews.ts`), applied in `arrivalChance` (`customers.ts`). No RNG change; runs without the rule keep their hashes.
  - Persist: `writeUpDay` validated as an integer >= 1 when present (`save.ts`).
  - UI: rule text (`ruleView.ts`), top bar cue "Write-up: +25% customers today." and summary line "Write-up: +25% customers tomorrow" (`criticView.ts`, `DaySummary.tsx`).
  - Harness: Press pass own metric is sales/day plus write-ups/run (`harness/franchise.ts`).
  - Docs: GAME_DESIGN 8.2, 9, changelog; plan section "Press pass: write-up".
- **Active Decisions / Constraints:**
  - 20-seed `--rule-compare`: Press pass sales/day +1% ($605.74 vs $601.43), chain median 23 (same as baseline), 3.55 write-ups per run. Below the +5-8% target; no number changed.
  - One seed shows "soup sold 0 (on the menu)" with Press pass; not investigated.
  - Perf and harness timing tests may time out on a loaded machine; run them alone.
- **Exact Next Step:** The user decides whether +1% is acceptable or raises the write-up (higher percent, or two days), then re-run `npm run sim -- --rule-compare --seeds 20 > log` (13+ minutes).
