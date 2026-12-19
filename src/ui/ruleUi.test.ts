// The in-run texts under house rules (GAME_DESIGN 8.2): the Run stat's rule list, trend and critic
// numbers, shelf life on tiles, ingredient prices and the season view. Each with the no-rules control.

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { DEFS } from '../content/index.ts'
import { criticDay } from '../sim/critic.ts'
import { itemCost } from '../sim/season.ts'
import { criticNotice, writeUpSummary } from './criticView.ts'
import { runRuleLines } from './ruleView.ts'
import { costTitle, seasonDetails, seasonEffects, seasonForecast, seasonView } from './seasonView.ts'
import { createStore, newGameState } from './store.ts'
import { freshnessSeconds } from './tileInfo.ts'
import TopBar from './TopBar.tsx'
import { trendView } from './trendView.ts'
import { createUiStore } from './uiState.ts'

const restaurant = (rules?: Record<string, number>) => {
  const s = newGameState(DEFS, 'friesSaladLine')
  s.tier = 'restaurant'
  s.day = 8 // summer
  if (rules !== undefined) s.rules = rules
  return s
}

describe('runRuleLines', () => {
  it('lists the rules of the run in defs order, nothing without rules', () => {
    expect(runRuleLines({}, DEFS)).toEqual([])
    const lines = runRuleLines({ rules: { pressPass: 1, coldRoom: 2, ghost: 1 } }, DEFS)
    expect(lines).toHaveLength(2)
    expect(lines[0]).toBe('🧊 Cold room: Fresh produce and dishes last 100% longer, also before a full pass drops them')
    expect(lines[1]).toContain('📰 Press pass')
  })
})

describe('rule-aware texts', () => {
  it('trend and critic numbers', () => {
    expect(trendView(restaurant(), DEFS)?.factor).toBe('×2')
    const strong = trendView(restaurant({ trendsetter: 1 }), DEFS)
    expect(strong?.factor).toBe('×2')
    expect(strong?.text).toContain('2x demand, sells for 20% extra')
    expect(trendView(restaurant(), DEFS)?.text).not.toContain('extra')
    const s = restaurant()
    let day = 2
    while (!criticDay(s.seed, day)) day += 1
    s.day = day
    expect(criticNotice(s, DEFS)?.text).toContain('counts 10x')
    expect(criticNotice({ ...s, rules: { pressPass: 1 } }, DEFS)?.text).toContain('counts 15x')
  })

  it('write-up text', () => {
    const s = restaurant({ pressPass: 1 })
    expect(writeUpSummary(s, DEFS)).toBeNull()
    s.writeUpDay = s.day + 1
    expect(writeUpSummary(s, DEFS)).toBe('Write-up: sales pay +30% tomorrow')
    expect(writeUpSummary({ ...s, rules: undefined }, DEFS)).toBeNull()
    s.writeUpDay = s.day
    s.phase = 'build'
    expect(criticNotice(s, DEFS)?.text).toBe('Write-up: sales pay +30% today.')
  })

  it('shelf life', () => {
    const dish = { id: 1, type: 'fries', bornTick: 0 }
    expect(freshnessSeconds(DEFS, dish, 100)).toBe(50)
    expect(freshnessSeconds(DEFS, dish, 100, 150)).toBe(80)
  })

  it('shows no seasonal ingredient prices while the supplier fixes them', () => {
    const plain = seasonView(restaurant(), DEFS)
    const fixed = seasonView(restaurant({ supplier: 1 }), DEFS)
    if (plain === null || fixed === null) throw new Error('no season')
    expect(plain.costChanges.length).toBeGreaterThan(0)
    expect(fixed.costChanges).toEqual([])
    expect(fixed.tasteChanges).toEqual(plain.tasteChanges)
    expect(seasonEffects(fixed)[0]).toEqual({ label: 'Prices', value: 'Fixed by your supplier' })
    expect(seasonDetails(fixed)).toContain('Prices: fixed by your supplier')
    expect(seasonForecast(restaurant({ supplier: 1 }), DEFS)?.costChanges).toEqual([])
    expect(itemCost(restaurant({ supplier: 1 }), DEFS, 'tomato')).toBe(36)
    expect(costTitle(36, 40, true)).toContain("supplier's fixed price")
    expect(costTitle(30, 40)).toContain("season's prices")
  })
})

describe('top bar Run stat', () => {
  const html = (rules?: Record<string, number>): string => {
    const store = createStore(DEFS, restaurant(rules))
    const ctx = { store, ui: createUiStore() }
    return renderToStaticMarkup(createElement(TopBar, {
      ctx, store, snap: store.getSnapshot(), run: 2, onNewGame: () => undefined, onOpenService: () => undefined,
    }))
  }
  it('is a plain stat without rules and a disclosure with them', () => {
    expect(html()).toContain('<dl class="stat stat-run" title="Franchise run 2">')
    const out = html({ supplier: 1 })
    expect(out).toContain('stat-disc stat-run')
    expect(out).toContain('House rules of franchise run 2, 🚚 Fixed-price supplier')
  })
})
