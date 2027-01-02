// Prestige tiers (GAME_DESIGN 8.2, Prestige tiers; provisional, user decision 2026-12-16). Bought with franchise
// points between runs; each tier includes the lower ones. Tier 0 (the base game) has no def: rent 100%, points 100%,
// RULE_SLOTS rule slots and BRANCH_MAX branches (sim/constants.ts). The 4th branch's opening fee is in
// BRANCH_OPEN_FEES. Gold also cuts ordinary customers' patience 20% (patienceDelta, 2026-12-17). Plans: doc/plans/2026-12-16-prestige-tiers.md,
// doc/plans/2026-12-17-gold-challenge.md.

import type { PrestigeTierDef } from '../sim/types.ts'

export const PRESTIGE_TIERS: PrestigeTierDef[] = [
  { tier: 1, name: 'Bronze', cost: 40, rentPercent: 125, pointsPercent: 125, ruleSlots: 3, branchMax: 3 },
  { tier: 2, name: 'Silver', cost: 60, rentPercent: 150, pointsPercent: 150, ruleSlots: 3, branchMax: 4 },
  { tier: 3, name: 'Gold', cost: 80, rentPercent: 175, pointsPercent: 175, ruleSlots: 3, branchMax: 4, patienceDelta: -20 },
]
