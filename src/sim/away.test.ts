// Away pay (GAME_DESIGN 4): shift counting, the split, and the collectAway command.

import { describe, expect, it } from 'vitest'
import { awayPay, awayShifts } from './away.ts'
import { applyCommand } from './commands.ts'
import { createGame, emptyDayStats } from './game.ts'
import type { Defs, GameState } from './types.ts'

// Sim tests may not import src/content; nothing here needs items, buildings or dishes.
const DEFS: Defs = { items: {}, buildings: {} as Defs['buildings'], stationRecipes: [], dishes: {} }

const HOUR = 60 * 60 * 1000

/** A restaurant whose last day made `profit` cents, with branch nights `nets` and open branches `open`. */
function restaurant(profit: number, nets: { id: number; net: number }[] = [], open: number[] = nets.map((n) => n.id)): GameState {
  const s = createGame(DEFS, 'away')
  s.tier = 'restaurant'
  s.lastDay = { ...emptyDayStats(1), sales: Math.max(0, profit), ingredientCost: Math.max(0, -profit) }
  if (nets.length > 0) s.lastDay.branches = nets.map((n) => ({ ...n, rent: 0 }))
  if (open.length > 0) s.branches = open.map((id) => ({ id }) as NonNullable<GameState['branches']>[number])
  return s
}

describe('awayShifts', () => {
  it('counts whole shifts up to the cap; a partial shift and a clock going backwards pay nothing', () => {
    expect(awayShifts(2 * HOUR - 1)).toBe(0)
    expect(awayShifts(2 * HOUR)).toBe(1)
    expect(awayShifts(5 * HOUR)).toBe(2)
    expect(awayShifts(100 * HOUR)).toBe(4)
    expect(awayShifts(-5 * HOUR)).toBe(0)
    expect(awayShifts(Number.NaN)).toBe(0)
  })
})

describe('awayPay', () => {
  it('pays AWAY_PERCENT (15) of the last day per shift', () => {
    expect(awayPay(restaurant(40000), 4)).toEqual({ shifts: 4, flagship: 24000, branches: 0, total: 24000 })
    expect(awayPay(restaurant(10001), 1).total).toBe(1500)
  })
  it('pays nothing for a losing day, at the stall and before the first day', () => {
    expect(awayPay(restaurant(-500), 4).total).toBe(0)
    expect(awayPay({ ...restaurant(40000), tier: 'stall' }, 4).total).toBe(0)
    expect(awayPay({ ...restaurant(40000), lastDay: null }, 4).total).toBe(0)
  })
  it('counts open branches only, and the two parts sum to the total', () => {
    const s = restaurant(20000, [{ id: 1, net: 8000 }, { id: 2, net: 4000 }], [1])
    expect(awayPay(s, 1)).toEqual({ shifts: 1, flagship: 3000, branches: 1200, total: 4200 })
    const negative = restaurant(20000, [{ id: 1, net: -8000 }])
    expect(awayPay(negative, 1)).toEqual({ shifts: 1, flagship: 1800, branches: 0, total: 1800 })
  })
})

describe('collectAway command', () => {
  it('changes money and events only', () => {
    const s = restaurant(40000)
    const out = applyCommand(s, DEFS, { type: 'collectAway', shifts: 2 })
    expect(out.result.ok).toBe(true)
    expect(out.state).toEqual({ ...s, money: s.money + 12000, events: [...s.events, { type: 'awayCollected', tick: s.tick, shifts: 2, cents: 12000 }] })
  })
  it('is rejected at the stall, for bad shift counts and when there is nothing to pay', () => {
    const reason = (s: GameState, shifts: number): string | null => {
      const out = applyCommand(s, DEFS, { type: 'collectAway', shifts })
      expect(out.result.ok || out.state === s).toBe(true)
      return out.result.ok ? null : out.result.reason
    }
    expect(reason({ ...restaurant(40000), tier: 'stall' }, 1)).toBe('locked by tier')
    for (const bad of [0, 5, 1.5, -1, Number.NaN]) expect(reason(restaurant(40000), bad)).toBe('invalid command')
    expect(reason(restaurant(0), 4)).toBe('invalid command')
  })
})
