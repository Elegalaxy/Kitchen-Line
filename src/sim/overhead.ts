// The flagship's nightly costs (GAME_DESIGN 6.6): rent at the restaurant tier, scaled by the prestige rent
// percent. Paid at day end out of what is there: cash never goes below zero, so the player can always recover.
// The day records what was paid (economy.ts `profitOf` subtracts it). Branch test days have no `flagshipRent`
// in their defs (branches.ts), and defs without it (fixtures) charge nothing.

import { scaledRent } from './prestige.ts'
import type { Defs, GameState } from './types.ts'

/** Rent per night in cents with `expansion` steps owned, at the state's prestige tier (whatever the game tier). */
export function rentAt(state: { prestige?: number }, defs: Defs, expansion: number): number {
  const rent = defs.flagshipRent
  return rent === undefined ? 0 : scaledRent(state, defs, rent.base + rent.perExpansion * expansion)
}

/** The rent due tonight: 0 at the stall. */
export function flagshipRent(state: Pick<GameState, 'tier' | 'expansion' | 'prestige'>, defs: Defs): number {
  return state.tier === 'restaurant' ? rentAt(state, defs, state.expansion) : 0
}

/** Mutates `state`: pay tonight's costs and record them in today's stats. */
export function payOverhead(state: GameState, defs: Defs): void {
  if (state.tier !== 'restaurant' || defs.flagshipRent === undefined) return
  const paid = Math.min(flagshipRent(state, defs), Math.max(0, state.money))
  state.money -= paid
  state.today.rent = paid
}
