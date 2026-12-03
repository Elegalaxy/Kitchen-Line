// One test per house rule (GAME_DESIGN 8.2) on the rule that reads it, each with a control: without
// `state.rules` the run is byte-identical (same stateHash) to one with no rule perks in the defs at all.

import { describe, expect, it } from 'vitest'
import { DEFS as BASE, friesKitchen } from './chainKit.ts'
import { CRITIC_ID_OFFSET, DAY_TICKS, RATINGS_KEPT } from './constants.ts'
import { arrivalChance, stepArrivals, stepCustomers } from './customers.ts'
import { criticArrivalTick, criticDay } from './critic.ts'
import { createGame } from './game.ts'
import { stateHash } from './hash.ts'
import { itemCost } from './season.ts'
import { writeUpPay } from './rules.ts'
import { clearOvernight, isSpoiled, stepSpoilage } from './spoil.ts'
import { runTicks } from './tick.ts'
import { tryInsert } from './transfer.ts'
import { currentTrend } from './trend.ts'
import type { Defs, GameState, Item, PerkDef, SeasonDef } from './types.ts'

const PERKS: PerkDef[] = [
  { id: 'coldRoom', name: 'Cold room', emoji: '', costs: [8, 12], effect: { rule: 'coldRoom' } },
  { id: 'nightShelf', name: 'Night shelf', emoji: '', costs: [10], effect: { rule: 'nightShelf' } },
  { id: 'supplier', name: 'Supplier', emoji: '', costs: [10], effect: { rule: 'supplier' } },
  { id: 'trendsetter', name: 'Trendsetter', emoji: '', costs: [8], effect: { rule: 'trendsetter' } },
  { id: 'pressPass', name: 'Press pass', emoji: '', costs: [8], effect: { rule: 'pressPass' } },
]
const DEFS: Defs = { ...BASE, perks: PERKS }

const item = (id: number, type: string, bornTick = 0): Item => ({ id, type, bornTick })

function passOf(s: GameState) {
  const pass = Object.values(s.buildings).find((b) => b.kind === 'pass')
  if (pass === undefined || pass.kind !== 'pass') throw new Error('no pass')
  return pass
}

describe('no rules', () => {
  it('a run of two days is byte-identical to one without any rule perk in the defs', () => {
    const run = (defs: Defs): string => {
      let s = friesKitchen()
      s = runTicks(s, defs, DAY_TICKS)
      s.phase = 'service'
      s.dayTick = 0
      return stateHash(runTicks(s, defs, DAY_TICKS))
    }
    expect(run(DEFS)).toBe(run(BASE))
  })
})

describe('Cold room', () => {
  it('lengthens the shelf life by half per level', () => {
    expect(isSpoiled(DEFS, item(1, 'fries'), 600)).toBe(true)
    expect(isSpoiled(DEFS, item(1, 'fries'), 600, 150)).toBe(false)
    expect(isSpoiled(DEFS, item(1, 'fries'), 899, 150)).toBe(false)
    expect(isSpoiled(DEFS, item(1, 'fries'), 900, 150)).toBe(true)
    expect(isSpoiled(DEFS, item(1, 'potato'), 99_999, 200)).toBe(false) // never spoils
  })
  it('keeps a dish on the shelf until 900 ticks at level 1 and 1200 at level 2', () => {
    const at = (tick: number, rules?: Record<string, number>): number => {
      const s = createGame(DEFS, 'k')
      s.rules = rules
      passOf(s).shelf = [item(1, 'fries')]
      s.tick = tick
      stepSpoilage(s, DEFS)
      return passOf(s).shelf.length
    }
    expect(at(600)).toBe(0)
    expect(at(899, { coldRoom: 1 })).toBe(1)
    expect(at(900, { coldRoom: 1 })).toBe(0)
    expect(at(1199, { coldRoom: 2 })).toBe(1)
    expect(at(1200, { coldRoom: 2 })).toBe(0)
  })
})

describe('Cold room on a full pass shelf', () => {
  it('gives up the oldest copy at 450 ticks without the rule, 675 at level 1 and 900 at level 2', () => {
    const accepts = (tick: number, rules?: Record<string, number>): boolean => {
      const s = createGame(DEFS, 'k')
      s.rules = rules
      s.tick = tick
      passOf(s).shelf = [1, 2, 3, 4].map((id) => item(id, 'fries'))
      return tryInsert(s, DEFS, passOf(s), item(5, 'fries', tick), 3)
    }
    for (const [rules, age] of [[undefined, 450], [{ coldRoom: 1 }, 675], [{ coldRoom: 2 }, 900]] as const) {
      expect(accepts(age - 1, rules), `before ${age}`).toBe(false)
      expect(accepts(age, rules), `at ${age}`).toBe(true)
    }
  })
})

describe('Night shelf', () => {
  const stocked = (rules?: Record<string, number>): GameState => {
    const s = friesKitchen()
    s.rules = rules
    passOf(s).shelf = [item(1, 'fries', s.tick)]
    return s
  }

  it('keeps the pass shelf through the cleanup and throws the rest away', () => {
    const plain = stocked()
    clearOvernight(plain, DEFS)
    expect(passOf(plain).shelf).toEqual([])
    const kept = stocked({ nightShelf: 1 })
    clearOvernight(kept, DEFS)
    expect(passOf(kept).shelf).toHaveLength(1)
    expect(kept.today.wasteOvernight).toBe(plain.today.wasteOvernight - 1)
    expect(Object.values(kept.buildings).some((b) => b.kind === 'belt' && b.slots.some((x) => x !== null))).toBe(false)
  })

  it('a kept dish keeps its age, so it still spoils the next service', () => {
    const s = createGame(DEFS, 'k')
    s.rules = { nightShelf: 1 }
    s.phase = 'service'
    s.menu = []
    s.dayTick = DAY_TICKS - 100
    passOf(s).shelf = [item(1, 'fries', 0)]
    const evening = runTicks(s, DEFS, 100)
    expect(evening.phase).toBe('summary')
    expect(passOf(evening).shelf).toEqual([item(1, 'fries', 0)])
    evening.phase = 'service'
    evening.dayTick = 0
    // Age 100 at close; the dish goes in the tick where its age reaches 600 (nothing ages overnight).
    expect(passOf(runTicks(evening, DEFS, 500)).shelf).toHaveLength(1)
    expect(passOf(runTicks(evening, DEFS, 501)).shelf).toHaveLength(0)
  })
})

const season: SeasonDef = { id: 'dear', name: 'Dear', emoji: '', costPercent: { potato: 150 }, tastePercent: {}, branchPercent: 100 }

describe('Fixed-price supplier', () => {
  const defs: Defs = { ...DEFS, seasons: [season, season, season, season] }

  it('charges 90 percent of the base at both tiers and ignores the season', () => {
    expect(itemCost({ tier: 'restaurant', day: 1 }, defs, 'potato')).toBe(45)
    expect(itemCost({ tier: 'restaurant', day: 1, rules: { supplier: 1 } }, defs, 'potato')).toBe(27)
    expect(itemCost({ tier: 'stall', day: 1, rules: { supplier: 1 } }, defs, 'potato')).toBe(27)
    expect(itemCost({ tier: 'stall', day: 1 }, defs, 'potato')).toBe(30)
    expect(itemCost({ tier: 'stall', day: 1, rules: { supplier: 1 } }, defs, 'nope')).toBeUndefined()
  })

  it('is what the pantry charges', () => {
    const plain = friesKitchen()
    const cheap = friesKitchen()
    cheap.rules = { supplier: 1 }
    const a = runTicks(plain, defs, 400)
    const b = runTicks(cheap, defs, 400)
    const spent = (s: GameState, from: GameState): number => s.today.ingredientCost - from.today.ingredientCost
    expect(spent(a, plain)).toBeGreaterThan(0)
    expect(spent(a, plain) % 45).toBe(0)
    expect(spent(b, cheap) % 27).toBe(0)
    expect(spent(b, cheap) / 27).toBe(spent(a, plain) / 45)
  })
})

const THREE: Defs = {
  ...DEFS,
  dishes: Object.fromEntries(
    ['fries', 'salad', 'soup'].map((id) => [id, { id, name: id, emoji: '', refPrice: 300, popularity: 3, startsUnlocked: true, unlockCost: 0 }]),
  ),
}

describe('Trendsetter', () => {
  const arrivals = (rules?: Record<string, number>): { share: number; rng: string } => {
    const s = createGame(THREE, 'demo')
    s.tier = 'restaurant'
    s.day = 3
    s.rules = rules
    s.menu = ['fries', 'salad', 'soup'].map((dish) => ({ dish, price: 300 }))
    const trend = currentTrend(s, THREE)
    let n = 0
    let first = 0
    for (let i = 0; i < 40000; i += 1) {
      s.tick = i
      s.dayTick = 0
      s.waiting = []
      stepArrivals(s, THREE)
      const c = s.waiting[0]
      if (c === undefined) continue
      n += 1
      if (c.prefs[0] === trend) first += 1
    }
    return { share: first / n, rng: JSON.stringify(s.rng.arrivals) }
  }

  it('leaves the demand and the arrival draws unchanged', () => {
    const plain = arrivals()
    const strong = arrivals({ trendsetter: 1 })
    expect(plain.share).toBeCloseTo(2 / 4, 1)
    expect(strong).toEqual(plain)
  })

  it('pays 20% extra on the trend dish only, at the restaurant tier only, and rates the menu price', () => {
    const sell = (dishAt: 'trend' | 'other', rules?: Record<string, number>, tier: 'stall' | 'restaurant' = 'restaurant') => {
      const s = createGame(THREE, 'demo')
      s.tier = 'restaurant'
      s.day = 3
      const trend = currentTrend(s, THREE) as string
      const dish = dishAt === 'trend' ? trend : (['fries', 'salad', 'soup'].find((d) => d !== trend) as string)
      s.tier = tier
      s.rules = rules
      const pass = Object.values(s.buildings).find((b) => b.kind === 'pass')
      if (pass === undefined || pass.kind !== 'pass') throw new Error('no pass')
      pass.shelf = [item(1, dish)]
      s.waiting = [{ id: 7, arriveTick: 0, prefs: [dish], dish, price: 333, budget: 400, patience: 500 }]
      const money = s.money
      s.dayTick = DAY_TICKS - 1 // closing: no arrivals, only the sale
      stepCustomers(s, THREE)
      return { paid: s.money - money, sales: s.today.sales, byDish: s.today.byDish[dish]?.sales, stars: s.ratings.at(-1) }
    }
    const plain = sell('trend')
    expect(plain).toMatchObject({ paid: 333, sales: 333, byDish: 333 })
    expect(sell('trend', { trendsetter: 1 })).toEqual({ paid: 400, sales: 400, byDish: 400, stars: plain.stars })
    expect(sell('other', { trendsetter: 1 }).paid).toBe(333)
    expect(sell('trend', { trendsetter: 1 }, 'stall').paid).toBe(333)
  })
})

describe('Press pass', () => {
  let day = 2
  while (!criticDay('demo', day)) day += 1
  const at = criticArrivalTick('demo', day)
  const visit = (rules?: Record<string, number>): GameState => {
    const s = createGame(DEFS, 'demo')
    s.tier = 'restaurant'
    s.day = day
    s.phase = 'service'
    s.rules = rules
    s.ratings = new Array<number>(RATINGS_KEPT).fill(3)
    s.tick = at
    s.dayTick = at
    stepCustomers(s, DEFS)
    return s
  }
  const critic = (s: GameState) => s.waiting.find((c) => c.id === CRITIC_ID_OFFSET + at)
  const later = (s: GameState, ticks: number): GameState => {
    s.tick = at + ticks
    s.dayTick = at + ticks
    stepCustomers(s, DEFS)
    return s
  }

  it('waits 360 ticks instead of 240', () => {
    expect(critic(visit())?.patience).toBe(240)
    expect(critic(visit({ pressPass: 1 }))?.patience).toBe(360)
  })
  it('counts a served rating 15 times instead of 10', () => {
    for (const [rules, weight] of [[undefined, 10], [{ pressPass: 1 }, 15]] as const) {
      const s = visit(rules)
      passOf(s).shelf = [item(1, 'fries', at)]
      later(s, 1)
      expect(s.today.critic?.served).toBe(true)
      expect(s.ratings.filter((r) => r === 5)).toHaveLength(weight)
    }
  })
  describe('write-up', () => {
    const served = (rules: Record<string, number> | undefined, wait: number): GameState => {
      const s = visit(rules)
      passOf(s).shelf = [item(1, 'fries', at + wait - 1)]
      return later(s, wait)
    }
    const pay = (writeUpDay: number | undefined, dayNo: number, tier: 'restaurant' | 'stall' = 'restaurant', rules: Record<string, number> | undefined = { pressPass: 1 }): number => {
      const s = createGame(DEFS, 'demo')
      s.tier = tier
      s.day = dayNo
      s.rules = rules
      s.writeUpDay = writeUpDay
      return writeUpPay(s, DEFS, 333)
    }
    it('a served 4+ star critic sets the next day', () => {
      const s = served({ pressPass: 1 }, 1)
      expect(s.today.critic?.stars).toBeGreaterThanOrEqual(4)
      expect(s.writeUpDay).toBe(day + 1)
    })
    it('none without the rule, for 3 stars or fewer, or for a lost critic', () => {
      expect(served(undefined, 1).writeUpDay).toBeUndefined()
      expect('writeUpDay' in served(undefined, 1)).toBe(false)
      const slow = served({ pressPass: 1 }, 355)
      expect(slow.today.critic?.served).toBe(true)
      expect(slow.today.critic?.stars).toBeLessThanOrEqual(3)
      expect(slow.writeUpDay).toBeUndefined()
      expect(later(visit({ pressPass: 1 }), 360).writeUpDay).toBeUndefined()
    })
    it('makes every sale pay 30% extra on that day only, at the restaurant tier only, with the rule on', () => {
      expect(pay(day + 1, day + 1)).toBe(100) // round(333 x 30 / 100)
      expect(pay(undefined, day + 1)).toBe(0)
      expect(pay(day + 1, day)).toBe(0)
      expect(pay(day + 1, day + 2)).toBe(0)
      expect(pay(day + 1, day + 1, 'stall')).toBe(0)
      expect(pay(day + 1, day + 1, 'restaurant', {})).toBe(0) // a stray writeUpDay does nothing without the rule
    })
    it('does not change the arrival chance', () => {
      const s = createGame(DEFS, 'demo')
      s.tier = 'restaurant'
      s.day = day + 1
      s.dayTick = 300
      const plain = arrivalChance(s, DEFS)
      s.rules = { pressPass: 1 }
      s.writeUpDay = day + 1
      expect(arrivalChance(s, DEFS)).toBe(plain)
    })
  })
  it('still counts a lost critic 3 times', () => {
    const s = later(visit({ pressPass: 1 }), 360)
    expect(s.today.critic?.served).toBe(false)
    expect(s.ratings.slice(-3)).toEqual([1, 1, 1])
    expect(s.ratings.at(-4)).not.toBe(1)
  })
})
