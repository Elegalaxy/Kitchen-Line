// Summary modal helpers (Step 15): deltas carry an arrow and a sign, "lower is better" flips
// the tone, zero shows no change; the takeaway uses recorded evidence and follows the KPIs.

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { DEFS } from '../content/index.ts'
import { DAY_TICKS } from '../sim/constants.ts'
import { emptyDayStats } from '../sim/game.ts'
import { bottleneckHintOf } from '../sim/summary.ts'
import { runTicks } from '../sim/tick.ts'
import type { DayStats, Defs, GameState, Review } from '../sim/types.ts'
import DaySummary from './DaySummary.tsx'
import { addOnsView, boilerHint, countDelta, dayTakeaway, idleDishesLabel, moneyDelta, pickReviews, secondsDelta, splitDishRows, starsDelta, starsText } from './daySummaryView.ts'
import { newGameState } from './store.ts'

describe('dish rows', () => {
  const none = { served: 0, lost: 0, sales: 0 }

  it('lists dishes with any non-zero stat and folds the rest, keeping the order', () => {
    const stats = new Map([
      ['a', none],
      ['b', { ...none, lost: 2 }],
      ['d', { ...none, served: 1, sales: 300 }],
      ['e', { ...none, sales: 100 }],
    ])
    expect(splitDishRows(['a', 'b', 'c', 'd', 'e'], stats)).toEqual({ active: ['b', 'd', 'e'], idle: ['a', 'c'] })
  })

  it('folds everything on a day with no activity', () => {
    expect(splitDishRows(['a', 'b'], new Map())).toEqual({ active: [], idle: ['a', 'b'] })
  })

  it('words the disclosure button', () => {
    expect(idleDishesLabel(1, false)).toBe('Show 1 dish with no activity')
    expect(idleDishesLabel(3, true)).toBe('Hide 3 dishes with no activity')
  })
})

describe('deltas', () => {
  it('shows arrow, sign and tone', () => {
    expect(moneyDelta(1550)).toEqual({ arrow: '▲', text: '+$15.50', tone: 'good' })
    expect(moneyDelta(-500)).toEqual({ arrow: '▼', text: '-$5.00', tone: 'bad' })
    expect(countDelta(3)).toEqual({ arrow: '▲', text: '+3', tone: 'good' })
  })

  it('treats a shorter wait as good', () => {
    expect(secondsDelta(-2.5)).toEqual({ arrow: '▼', text: '-2.5 s', tone: 'good' })
    expect(secondsDelta(1)).toEqual({ arrow: '▲', text: '+1.0 s', tone: 'bad' })
  })

  it('is flat at zero and null without data', () => {
    expect(countDelta(0)).toEqual({ arrow: '＝', text: 'no change', tone: 'flat' })
    expect(starsDelta(0.04)?.tone).toBe('flat')
    expect(moneyDelta(null)).toBeNull()
  })
})

describe('day takeaway', () => {
  const menu = [{ dish: 'fries', price: 600 }]
  const lost = (count: number) => ({ served: 0, sales: 0, lost: count })
  const takeaway = (patch: Partial<DayStats>, state: Partial<GameState> = {}) => {
    const day = { ...emptyDayStats(1), customers: 6, ...patch }
    return dayTakeaway(day, bottleneckHintOf(day), { tier: 'stall', menu, unlocked: ['fries', 'salad'], ...state }, DEFS)
  }

  it('uses an unoffered first choice as a suggestion, not a count of lost orders', () => {
    expect(takeaway({ lostNoMatch: 5, lostFull: 1, byDish: { salad: lost(2), soup: lost(4) } })).toEqual({
      kind: 'menu-gap', dish: 'salad',
      text: '5 customers found no match. Salad was a first choice but wasn’t on the menu. Try adding it in Menu and make sure it can reach the pass.',
    })
  })

  it('suggests a cheap main when most unmatched customers could not pay for their backup', () => {
    const day = { lostNoMatch: 5, byDish: { salad: lost(2), soup: lost(4) } }
    expect(takeaway({ ...day, lostBackup: 3 })).toEqual({
      kind: 'price',
      text: '5 customers found no match. 3 wanted a dish you don’t list and couldn’t afford your other dishes. Keep a cheap main on the menu.',
    })
    expect(takeaway({ ...day, lostBackup: 2 }).kind).toBe('menu-gap')
  })

  it('suggests a price change for a no-match first choice that was on the menu', () => {
    expect(takeaway({ lostNoMatch: 5, lostPatience: 1, byDish: { fries: lost(6) } })).toEqual({
      kind: 'price', dish: 'fries',
      text: '5 customers found no match. At least one customer couldn’t afford their first choice: Fries. Try a lower price.',
    })
  })

  it('does not pin a mixed loss to a dish without evidence, but can use a retained no-match review', () => {
    const day = { lostNoMatch: 3, lostPatience: 1, lostFull: 2, byDish: { fries: lost(3), salad: lost(2), burger: lost(1) } }
    expect(takeaway(day).kind).toBe('no-match')
    const review: Review = { stars: 2, text: 'Nothing fit', reason: 'noMatch', dish: 'fries' }
    expect(takeaway({ ...day, reviews: [review] })).toMatchObject({ kind: 'price', dish: 'fries' })
  })

  it('recommends adding a main if the only listings are add-ons or out of season', () => {
    const state = { tier: 'restaurant' as const, menu: [{ dish: 'lemonade', price: 250 }, { dish: 'fishTaco', price: 1000 }] }
    expect(takeaway({ lostNoMatch: 6 }, state).text).toBe('6 customers found no match. Put a main dish you can serve on the menu.')
  })

  it('does not suggest an unoffered seasonal dish after its season ends', () => {
    const state = { tier: 'restaurant' as const, unlocked: ['fries', 'salad', 'springRoll'] }
    expect(takeaway({ day: 7, lostNoMatch: 6, byDish: { springRoll: lost(6) } }, state).kind).toBe('no-match')
  })

  it('gives a production or queue action without mislabeling the lost orders', () => {
    expect(takeaway({ lostPatience: 4, lostNoMatch: 2, byDish: { salad: lost(2), fries: lost(4) } }).text)
      .toBe('Customers gave up waiting for Fries. Try getting orders to the pass faster.')
    expect(takeaway({ lostFull: 5, lostPatience: 1 }).text)
      .toBe('Customers were turned away by a full queue. Try stocking the pass before the rush.')
  })

  it('distinguishes in-service waste, close, no arrivals, and a clean service', () => {
    expect(takeaway({ served: 6, wasteSpoiled: 2, spoiledByItem: { tomato: 2 } }).text)
      .toBe('Tomato went to waste during service. Try slowing the pantry supply.')
    expect(takeaway({ served: 6, wasteSpoiled: 9, spoiledByItem: { fries: 9 }, shelfByItem: { fries: 8 } }).text)
      .toBe('Fries went off on the pass shelf: you made more than you sold. Slow or pause the pantry that supplies it.')
    expect(takeaway({ served: 6, wasteSpoiled: 9, spoiledByItem: { fries: 9 }, shelfByItem: { fries: 4 } }).text)
      .toContain('during service')
    expect(takeaway({ served: 6, wasteSpoiled: 2, wasteOvernight: 2 }).text).toContain('pausing pantries before closing')
    expect(takeaway({ served: 5 }).kind).toBe('closing')
    expect(takeaway({ customers: 0 }).text).toContain('No customers arrived. Run another service')
    expect(takeaway({ served: 6 }).kind).toBe('none')
  })
})

describe('DaySummary placement', () => {
  const render = (state: GameState) => renderToStaticMarkup(createElement(DaySummary, {
    state, defs: DEFS, onDismiss: () => {}, onTogglePantries: () => {},
  }))

  it('shows one takeaway after the cards and before comparisons on the audited fries-line day', () => {
    const state = runTicks(newGameState(DEFS, 'friesLine'), DEFS, DAY_TICKS)
    expect(state.lastDay).toMatchObject({ served: 31, lostPatience: 0, lostNoMatch: 13 })
    const html = render(state)
    expect(html).toMatch(/<\/dl><p class="sum-hint"><strong>Takeaway:<\/strong> 13 customers found no match\. Salad was a first choice.*?<\/p><p class="sum-note num">First day/)
    expect(html.match(/Takeaway:/g)).toHaveLength(1)
    expect(html).toContain('Lost: no match')
    expect(html).toContain('Back to kitchen')
    expect(html).toContain('<h2 id="sum-title" class="sum-title" tabindex="-1">')
  })

  it('keeps the first-day Salad tutorial when the takeaway is about a different problem', () => {
    const state = newGameState(DEFS, 'friesLine')
    state.phase = 'summary'
    state.lastDay = { ...emptyDayStats(1), customers: 4, lostPatience: 4, byDish: { fries: { served: 0, lost: 4, sales: 0 } } }
    const html = render(state)
    expect(html).toContain('Customers gave up waiting for Fries.')
    expect(html).toContain('Tutorial: Add Salad in the Menu tab')
  })
})

describe('boilerHint', () => {
  const boiler = (id: number) => ({ id, kind: 'boiler' }) as GameState['buildings'][number]
  const one = { 1: boiler(1) }
  const day: DayStats = { ...emptyDayStats(3), lostPatience: 4, byDish: { macAndCheese: { served: 10, lost: 4, sales: 0 } } }
  const stats = (working: number, from = 0) => () => ({ day: 3, from, out: 0, working, blocked: 0, ticks: 100 })

  it('suggests a second boiler when the only one was busy and pasta was lost', () => {
    expect(boilerHint(day, one, DEFS, stats(95))).toBe('Your one Boiler was busy 95% of service. A second Boiler would cook more pasta.')
  })

  it('stays quiet with a free boiler, two boilers, no lost pasta or partial counts', () => {
    expect(boilerHint(day, one, DEFS, stats(89))).toBeNull()
    expect(boilerHint(day, { 1: boiler(1), 2: boiler(2) }, DEFS, stats(95))).toBeNull()
    expect(boilerHint({ ...day, byDish: { fries: { served: 1, lost: 4, sales: 0 } } }, one, DEFS, stats(95))).toBeNull()
    expect(boilerHint({ ...day, lostPatience: 0 }, one, DEFS, stats(95))).toBeNull()
    expect(boilerHint(day, one, DEFS, stats(95, 500))).toBeNull()
    expect(boilerHint(day, one, DEFS, () => null)).toBeNull()
  })
})

describe('starsText and pickReviews', () => {
  it('fills and clamps stars', () => {
    expect(starsText(3)).toBe('★★★☆☆')
    expect(starsText(9)).toBe('★★★★★')
    expect(starsText(-1)).toBe('☆☆☆☆☆')
  })

  it('picks up to 3 reviews, lowest first, stable for ties', () => {
    const r = (stars: number, text: string): Review => ({ stars, text, dish: null, reason: 'great' })
    const picked = pickReviews([r(5, 'a'), r(2, 'b'), r(4, 'c'), r(2, 'd'), r(1, 'e')])
    expect(picked.map((x) => x.text)).toEqual(['e', 'b', 'd'])
    expect(pickReviews([])).toEqual([])
  })
})

describe('addOnsView', () => {
  const defs = { dishes: { fries: {}, lemonade: { addOn: true } } } as unknown as Defs

  it('has no row without drinks sold or on the menu', () => {
    expect(addOnsView({}, [{ dish: 'fries', price: 300 }], defs)).toBeNull()
  })

  it('shows zero when a drink is on the menu but none sold', () => {
    expect(addOnsView({}, [{ dish: 'fries', price: 300 }, { dish: 'lemonade', price: 250 }], defs)).toEqual({ count: 0, cents: 0 })
  })

  it('shows the count and the money of the drinks sold', () => {
    expect(addOnsView({ addOnsSold: 12, addOnRevenue: 3000 }, [], defs)).toEqual({ count: 12, cents: 3000 })
  })
})
