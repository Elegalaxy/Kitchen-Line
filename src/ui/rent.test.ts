// Flagship rent (GAME_DESIGN 6.6): the amount, the cash floor, profit and goal 7, branch test days and old saves.

import { describe, expect, it } from 'vitest'
import { DEFS } from '../content/index.ts'
import { loadSave, serializeSave } from '../persist/save.ts'
import { blueprintOf } from '../sim/blueprint.ts'
import { branchDayResult } from '../sim/branches.ts'
import { endDay } from '../sim/day.ts'
import { profitOf } from '../sim/economy.ts'
import { createGame } from '../sim/game.ts'
import { flagshipRent, payOverhead } from '../sim/overhead.ts'
import type { Defs, GameState } from '../sim/types.ts'
import { newGameState } from './store.ts'

function restaurant(expansion = 0): GameState {
  const s = createGame(DEFS, 'rent')
  s.tier = 'restaurant'
  s.expansion = expansion
  s.phase = 'service'
  return s
}

describe('flagship rent', () => {
  it('is $20 plus $10 per expansion, scaled by the prestige tier, and nothing at the stall', () => {
    expect([0, 1, 2, 4].map((e) => flagshipRent(restaurant(e), DEFS))).toEqual([2000, 3000, 4000, 6000])
    expect(flagshipRent({ ...restaurant(2), prestige: 1 }, DEFS)).toBe(5000)
    expect(flagshipRent({ ...restaurant(2), tier: 'stall' }, DEFS)).toBe(0)
    const stall = createGame(DEFS, 'rent')
    payOverhead(stall, DEFS)
    expect(stall.today.rent).toBeUndefined()
  })

  it('never takes cash below zero and records what was paid', () => {
    for (const [money, paid] of [[10000, 4000], [1500, 1500], [0, 0]] as const) {
      const s = { ...restaurant(2), money }
      s.today = { ...s.today }
      payOverhead(s, DEFS)
      expect([s.money, s.today.rent]).toEqual([money - paid, paid])
    }
  })

  it('counts in the day profit, the history and goal 7', () => {
    const s = restaurant(2)
    s.today.sales = 500000
    s.tierProfitStart = 0
    endDay(s, DEFS)
    expect(s.lastDay?.rent).toBe(4000)
    expect(profitOf(s.lastDay!)).toBe(496000)
    expect(s.totals.profit).toBe(496000)
    expect(s.history?.at(-1)?.profit).toBe(496000)
    expect(s.goalsDone).not.toContain('restaurant-profit')
  })

  it('is not charged on a branch test day', () => {
    const flagship = newGameState(DEFS, 'friesLine')
    const bp = blueprintOf(flagship, DEFS)
    const area = DEFS.branchAreas![0]
    const ctx = { seed: 'rent|branch|1', day: 1, ratings: flagship.ratings }
    const without: Defs = { ...DEFS, flagshipRent: undefined }
    expect(branchDayResult(bp, area, ctx, DEFS)).toEqual(branchDayResult(bp, area, ctx, without))
  })

  it('round-trips in a save; a restaurant save without it still loads; a bad value is refused', () => {
    const s = restaurant(2)
    endDay(s, DEFS)
    const saved = serializeSave(s, 'x')
    expect(loadSave(saved).ok).toBe(true)
    const old = structuredClone(s)
    delete old.lastDay!.rent
    expect(loadSave(serializeSave(old, 'x')).ok).toBe(true)
    old.lastDay!.rent = -1
    expect(loadSave(serializeSave(old, 'x')).ok).toBe(false)
  })
})
