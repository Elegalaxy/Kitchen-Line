// View text for the house rules (GAME_DESIGN 8.2): what a rule does at a level, and the list of the rules on
// in the current run. The numbers come from `ruleEffects` (sim/rules.ts), so the text follows the constants.
// Pure and unit-tested.

import { RULE_WRITEUP_MIN_STARS, TICKS_PER_SECOND } from '../sim/constants.ts'
import { isRulePerk, ruleEffects } from '../sim/rules.ts'
import type { Defs, GameState, PerkDef } from '../sim/types.ts'

/** What rule perk `perk` does at `level` ("" for a starting perk). */
export function ruleText(perk: PerkDef, level: number): string {
  const e = ruleEffects({ rules: { [perk.id]: level } }, { perks: [perk] })
  const neutral = ruleEffects({}, {})
  switch (perk.effect.rule) {
    case 'coldRoom':
      return `Fresh produce and dishes last ${e.spoilPercent - 100}% longer, also before a full pass drops them`
    case 'nightShelf':
      return 'Dishes on the pass stay overnight (they still spoil with age)'
    case 'supplier':
      return `Ingredients cost ${e.fixedPantryPercent}% of base price in every season`
    case 'trendsetter':
      return `The day's trend dish sells for ${e.trendBonusPercent}% extra`
    case 'pressPass':
      return `Critic waits ${e.criticPatience / TICKS_PER_SECOND} s instead of ${neutral.criticPatience / TICKS_PER_SECOND} s; a served critic counts ${e.criticWeight}x instead of ${neutral.criticWeight}x; a critic who leaves ${RULE_WRITEUP_MIN_STARS}+ stars makes every sale pay +${e.writeUpPercent}% the next day`
    default:
      return ''
  }
}

/** One line per rule on in this run, in defs order: "🧊 Cold room: ..." (empty without rules). */
export function runRuleLines(state: Pick<GameState, 'rules'>, defs: Pick<Defs, 'perks'>): string[] {
  const rules = state.rules
  if (rules === undefined) return []
  return (defs.perks ?? [])
    .filter((p) => isRulePerk(p) && Object.hasOwn(rules, p.id))
    .map((p) => `${p.emoji} ${p.name}: ${ruleText(p, rules[p.id])}`)
}
