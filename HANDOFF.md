# Project Handoff State

- **Last Updated By:** Claude (implementer, Press pass write-up, 2026-12-03)
- **Current Goal:** Press pass rework done: a served critic with 4+ stars makes every sale the next day pay +30% (user decision 2026-12-03).
- **Recent Changes & Files Touched:**
  - Sim: `RULE_WRITEUP_PERCENT` / `RULE_WRITEUP_MIN_STARS` (`constants.ts`), `RuleEffects.writeUpPercent`, `writeUpBonus` and `writeUpPay` (`rules.ts`), optional `GameState.writeUpDay` (`types.ts`) set in `submitRating` (`reviews.ts`), paid in `stepCustomers` sales (`customers.ts`). Arrivals untouched; runs without the rule keep their hashes.
  - Persist: `writeUpDay` validated as an integer >= 1 when present (`save.ts`).
  - UI: rule text (`ruleView.ts`), top bar cue "Write-up: sales pay +30% today." and summary line "Write-up: sales pay +30% tomorrow" (`criticView.ts`, `DaySummary.tsx`).
  - Harness: Press pass own metric is sales/day plus write-ups/run (`harness/franchise.ts`).
  - Docs: GAME_DESIGN 8.2, 9, changelog; plan section "Press pass: write-up".
- **Active Decisions / Constraints:**
  - 20-seed `--rule-compare`: Press pass sales/day +5% ($632.23 vs $601.43), chain median 23 (same as baseline), 3.50 write-ups per run, no issues. Arrival bonuses (+25%, +50%) gave only +1% (kitchen at capacity), so the user chose a price bonus.
  - One seed shows "soup sold 0 (on the menu)" with Press pass; not investigated.
  - Perf and harness timing tests may time out on a loaded machine; run them alone.
- **Exact Next Step:** No open rule-perk decision. Ideas: teach the scripted player to buy rules with franchise points; prestige tiers stay [later].
