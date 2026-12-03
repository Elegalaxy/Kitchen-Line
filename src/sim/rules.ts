// House rules (GAME_DESIGN 8.2, rule perks, provisional, 2026-12-01). A rule perk changes a rule for one
// whole run. The run keeps the rules that are on in `GameState.rules` (perk id to level; absent when none),
// and `ruleEffects` turns them into the numbers the rules read: spoil.ts, season.ts, trend.ts, critic.ts
// reviews.ts and customers.ts (write-up sales). Every neutral value is today's constant, so a consumer behaves exactly as before without
// rules. Unknown ids and perks without a rule are ignored. Pure: no random draw, no mutation.

import {
  CRITIC_PATIENCE,
  CRITIC_RATING_WEIGHT,
  PASS_DROP_AGE_TICKS,
  RULE_COLD_ROOM_PERCENT,
  RULE_CRITIC_PATIENCE,
  RULE_CRITIC_WEIGHT,
  RULE_SUPPLIER_PERCENT,
  RULE_WRITEUP_PERCENT,
  RULE_TREND_BONUS_PERCENT,
} from './constants.ts'
import type { Defs, GameState, PerkDef } from './types.ts'

export type RuleEffects = {
  /** Shelf life of spoiling items, and the pass drop age, as a percent of the base (100 = unchanged). */
  spoilPercent: number
  /** The overnight cleanup leaves the pass shelves alone. */
  keepPassShelf: boolean
  /** Every ingredient costs this percent of its base cost and season prices are ignored; null: normal prices. */
  fixedPantryPercent: number | null
  /** Extra money on a sale of the day's trend dish, as a percent of its price (0 = none). */
  trendBonusPercent: number
  /** Patience of a food critic in ticks. */
  criticPatience: number
  /** How many times a served critic's rating counts. */
  criticWeight: number
  /** Percent extra every sale pays the day after a served critic left 4+ stars (0 = no write-up). */
  writeUpPercent: number
}

export function isRulePerk(perk: PerkDef): boolean {
  return perk.effect.rule !== undefined
}

export function ruleEffects(state: Pick<GameState, 'rules'>, defs: Pick<Defs, 'perks'>): RuleEffects {
  const out: RuleEffects = {
    spoilPercent: 100,
    keepPassShelf: false,
    fixedPantryPercent: null,
    trendBonusPercent: 0,
    criticPatience: CRITIC_PATIENCE,
    criticWeight: CRITIC_RATING_WEIGHT,
    writeUpPercent: 0,
  }
  const rules = state.rules
  if (rules === undefined) return out
  for (const perk of defs.perks ?? []) {
    const kind = perk.effect.rule
    if (kind === undefined || !Object.hasOwn(rules, perk.id)) continue
    const level = Math.min(rules[perk.id], perk.costs.length)
    if (!(level >= 1)) continue
    switch (kind) {
      case 'coldRoom':
        out.spoilPercent = 100 + RULE_COLD_ROOM_PERCENT * level
        break
      case 'nightShelf':
        out.keepPassShelf = true
        break
      case 'supplier':
        out.fixedPantryPercent = RULE_SUPPLIER_PERCENT
        break
      case 'trendsetter':
        out.trendBonusPercent = RULE_TREND_BONUS_PERCENT
        break
      case 'pressPass':
        out.criticPatience = RULE_CRITIC_PATIENCE
        out.criticWeight = RULE_CRITIC_WEIGHT
        out.writeUpPercent = RULE_WRITEUP_PERCENT
        break
    }
  }
  return out
}

/** Percent extra every sale pays today from a critic's write-up yesterday (0 when none applies). The day must match exactly, so an old value never applies later. */
export function writeUpBonus(state: Pick<GameState, 'rules' | 'day' | 'tier' | 'writeUpDay'>, defs: Pick<Defs, 'perks'>): number {
  if (state.writeUpDay === undefined || state.writeUpDay !== state.day || state.tier !== 'restaurant') return 0
  return ruleEffects(state, defs).writeUpPercent
}

/** Cents paid on top of `price` for a sale today because of the write-up (0 when none applies). */
export function writeUpPay(state: Pick<GameState, 'rules' | 'day' | 'tier' | 'writeUpDay'>, defs: Pick<Defs, 'perks'>, price: number): number {
  const percent = writeUpBonus(state, defs)
  return percent === 0 ? 0 : Math.round((price * percent) / 100)
}

/** Age in ticks at which a full pass shelf gives up its oldest copy (GAME_DESIGN 5.3; longer with Cold room). */
export function passDropAge(state: Pick<GameState, 'rules'>, defs: Pick<Defs, 'perks'>): number {
  return spoilLife(PASS_DROP_AGE_TICKS, ruleEffects(state, defs).spoilPercent)
}

/** Shelf life in ticks of an item whose base life is `base`, at `spoilPercent`. */
export function spoilLife(base: number, spoilPercent: number): number {
  return spoilPercent === 100 ? base : Math.round((base * spoilPercent) / 100)
}
