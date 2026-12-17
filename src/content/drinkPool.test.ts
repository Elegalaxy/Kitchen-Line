// Drinks pack (plan Step 2): an add-on is never in the customer taste pool, the trend pool or the critic's choice.
// Real content: lemonadeLine at the restaurant tier with fries and lemonade on the menu.

import { describe, expect, it } from 'vitest'
import { blueprintOf } from '../sim/blueprint.ts'
import { branchDayResult } from '../sim/branches.ts'
import { criticDish } from '../sim/critic.ts'
import { createGame } from '../sim/game.ts'
import { applyLayout } from '../sim/layout.ts'
import { runTicks } from '../sim/tick.ts'
import { trendCandidates } from '../sim/trend.ts'
import { applyCommand } from '../sim/commands.ts'
import { DEFS } from './index.ts'
import { LAYOUTS, LAYOUT_SETUP } from './layouts.ts'

describe('add-ons stay out of the dish pools', () => {
  const loaded = applyLayout(createGame(DEFS, 'pool'), DEFS, LAYOUTS['lemonadeLine'], LAYOUT_SETUP['lemonadeLine'])

  it('the trend pool and the critic skip a drink', () => {
    expect(loaded.rejected).toEqual([])
    const s = structuredClone(loaded.state)
    expect(s.unlocked).toContain('lemonade')
    expect(trendCandidates(s, DEFS)).not.toContain('lemonade')
    // Lemonade has popularity 1 like fries would tie; put it first on the menu: the critic still orders fries.
    s.menu = [{ dish: 'lemonade', price: 250 }, { dish: 'fries', price: 300 }]
    expect(criticDish(s, DEFS)).toBe('fries')
    s.menu = [{ dish: 'lemonade', price: 250 }]
    expect(criticDish(s, DEFS)).toBeNull()
  })

  it('no customer ever wants a drink', () => {
    let s = applyCommand(loaded.state, DEFS, { type: 'openService' }).state
    let customers = 0
    for (let t = 0; t < 4000; t += 1) {
      s = runTicks(s, DEFS, 1)
      for (const c of s.waiting) {
        customers += 1
        expect(c.prefs).not.toContain('lemonade')
        expect(c.prefs).not.toContain('smoothie')
      }
    }
    expect(customers).toBeGreaterThan(0)
  }, 30_000) // 4000 single-tick steps with a clone-heavy loop: about 5 s alone, so the default limit flaked under load
})

describe('add-ons through the normal sim', () => {
  it('a branch test day sells drinks when the blueprint menu has one', () => {
    const state = structuredClone(applyLayout(createGame(DEFS, 'branch'), DEFS, LAYOUTS['lemonadeLine'], LAYOUT_SETUP['lemonadeLine']).state)
    state.ratings = [5, 5, 5, 5]
    const area = DEFS.branchAreas?.[0]
    if (area === undefined) throw new Error('no branch area')
    const bp = blueprintOf(state, DEFS)
    expect(bp.menu.map((m) => m.dish)).toContain('lemonade')
    const ctx = { seed: 'branch|1', day: 5, ratings: state.ratings }
    const withDrink = branchDayResult(bp, area, ctx, DEFS)
    const without = branchDayResult({ ...bp, menu: bp.menu.filter((m) => m.dish !== 'lemonade') }, area, ctx, DEFS)
    expect(withDrink.served).toBe(without.served) // same customers: a drink never changes who is served
    expect(withDrink.sales).toBeGreaterThan(without.sales)
  })
})
