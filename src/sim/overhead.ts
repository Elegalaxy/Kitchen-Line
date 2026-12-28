// The flagship's nightly costs: rent at the restaurant tier (GAME_DESIGN 6.6), scaled by the prestige rent
// percent, then the waiters' wages (6.7). Paid at day end out of what is there: cash never goes below zero, so the player can always recover.
// The day records what was paid (economy.ts `profitOf` subtracts it). Branch test days have no `flagshipRent`
// in their defs (branches.ts), and defs without it (fixtures) charge nothing.

import { WAITER_WAGE } from './constants.ts'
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

/** The wages due tonight in cents: 0 at the stall and without waiters. */
export function wagesDue(state: Pick<GameState, 'tier' | 'dining'>): number {
  return state.tier === 'restaurant' ? (state.dining?.waiters ?? 0) * WAITER_WAGE : 0
}

/** Mutates `state`: take up to `due` cents out of the cash there is and return what was paid. */
function pay(state: GameState, due: number): number {
  const paid = Math.min(due, Math.max(0, state.money))
  state.money -= paid
  return paid
}

/** Mutates `state`: pay tonight's costs (rent first, then wages) and record them in today's stats. */
export function payOverhead(state: GameState, defs: Defs): void {
  if (state.tier !== 'restaurant') return
  if (defs.flagshipRent !== undefined) state.today.rent = pay(state, flagshipRent(state, defs))
  const wages = wagesDue(state)
  if (wages > 0) state.today.wages = pay(state, wages)
}
