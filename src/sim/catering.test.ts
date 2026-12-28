// Tests for catering orders (GAME_DESIGN 6.5). Fixtures are inline Defs (sim tests may import only vitest and src/sim).
// Checked: the offer exists only at the restaurant tier after the upgrade day, never for an add-on or an out-of-season
// dish, and is the same for the same seed and day; accepting and cancelling (build phase only, no offer rejected, twice
// is a no-op); walk-ins are served before the order; delivered copies pay the reference price and the bonus is paid once;
// catering money is not a served customer; a missed order pushes three one-star ratings and draws nothing from any
// stream; the order is closed and removed at day end.

import { describe, expect, it } from 'vitest'
import { cateringDay, cateringOffer, nextCateringDay, setCatering, stepCatering } from './catering.ts'
import { applyCommand } from './commands.ts'
import {
  CATERING_BONUS_PERCENT,
  CATERING_DAY_MODULUS,
  CATERING_DUE_TICK,
  CATERING_MISSED_STARS,
  CATERING_MISSED_WEIGHT,
  CATERING_PAIR_MODULUS,
  CATERING_PAIR_QTY_MAX,
  CATERING_PAIR_QTY_MIN,
  CATERING_QTY_MAX,
  CATERING_QTY_MIN,
} from './constants.ts'
import { stepCustomers } from './customers.ts'
import { endDay } from './day.ts'
import { createGame } from './game.ts'
import type { Building, BuildingDef, BuildingKind, Customer, Defs, DishDef, GameState, SeasonDef } from './types.ts'

function b(kind: BuildingKind, cost: number, extra: Partial<BuildingDef> = {}): BuildingDef {
  return { kind, name: kind, emoji: '?', cost, requiresTier: 'stall', tiles: 1, placeable: true, ...extra }
}

function dish(id: string, refPrice: number, extra: Partial<DishDef> = {}): DishDef {
  return { id, name: id, emoji: '', refPrice, popularity: 2, startsUnlocked: true, unlockCost: 0, ...extra }
}

const season = (id: string): SeasonDef => ({ id, name: id, emoji: '', costPercent: {}, tastePercent: {}, branchPercent: 100 })

const DEFS: Defs = {
  items: {
    fries: { id: 'fries', name: 'Fries', emoji: '', kind: 'dish' },
    lemonade: { id: 'lemonade', name: 'Lemonade', emoji: '', kind: 'dish' },
    roll: { id: 'roll', name: 'Roll', emoji: '', kind: 'dish' },
    salad: { id: 'salad', name: 'Salad', emoji: '', kind: 'dish' },
  },
  buildings: {
    belt: b('belt', 100),
    pantry: b('pantry', 1000),
    splitter: b('splitter', 800),
    merger: b('merger', 800),
    filter: b('filter', 1200),
    chopper: b('chopper', 2500),
    fryer: b('fryer', 4000),
    stove: b('stove', 6000),
    blender: b('blender', 5000),
    oven: b('oven', 7000),
    freezer: b('freezer', 6000),
    boiler: b('boiler', 6500),
    assembler: b('assembler', 5000, { tiles: 2 }),
    pass: b('pass', 0, { placeable: false }),
    bin: b('bin', 500),
  },
  stationRecipes: [],
  dishes: {
    fries: dish('fries', 300, { popularity: 3 }),
    lemonade: dish('lemonade', 250, { addOn: true }),
    // A spring-only dish: out of season on day 8 to 14 (summer).
    roll: dish('roll', 500, { season: 'spring' }),
    salad: dish('salad', 450),
  },
  seasons: [season('spring'), season('summer'), season('autumn'), season('winter')],
}

const SEED = 'catering'

/** The first day from `from` on that is a catering day for SEED. */
function cateringDayFrom(from: number): number {
  for (let d = from; d < from + 200; d += 1) if (cateringDay(SEED, d)) return d
  throw new Error('no catering day')
}

function passOf(s: GameState): Extract<Building, { kind: 'pass' }> {
  const p = Object.values(s.buildings).find((x) => x.kind === 'pass')
  if (p === undefined || p.kind !== 'pass') throw new Error('no pass')
  return p
}

/** A restaurant in the build phase on a catering day, fries on the menu (reference price 300). */
function buildScene(day = cateringDayFrom(3)): GameState {
  const s = createGame(DEFS, SEED)
  s.tier = 'restaurant'
  s.tierDay = 1
  s.phase = 'build'
  s.day = day
  s.menu = [{ dish: 'fries', price: 400 }]
  return s
}

/** A restaurant in service with an accepted order of `qty` fries and `copies` fries on the shelf. */
function serviceScene(qty: number, copies: number): GameState {
  const s = buildScene()
  const out = applyCommand(s, DEFS, { type: 'setCatering', accept: true })
  const next = out.state
  next.phase = 'service'
  next.dayTick = 100
  const order = next.catering
  if (order === undefined) throw new Error('not accepted')
  order.qty = qty
  order.bonus = Math.round((qty * 300 * CATERING_BONUS_PERCENT) / 100)
  let n = 1000
  passOf(next).shelf = Array.from({ length: copies }, () => ({ id: (n += 1), type: 'fries', bornTick: 0 }))
  return next
}

function walkIn(id: number): Customer {
  return { id, arriveTick: 0, prefs: ['fries'], budget: 1000, patience: 600, dish: 'fries', price: 400 }
}

describe('cateringOffer', () => {
  it('is a pure function: the same seed and day give the same offer, within the amount range, at the reference price', () => {
    const s = buildScene()
    const a = cateringOffer(s, DEFS)
    expect(a).toEqual(cateringOffer(structuredClone(s), DEFS))
    expect(a).not.toBeNull()
    expect(a?.dish).toBe('fries')
    expect(a?.qty).toBeGreaterThanOrEqual(CATERING_QTY_MIN)
    expect(a?.qty).toBeLessThanOrEqual(CATERING_QTY_MAX)
    expect(a?.pay).toBe(300) // the reference price, not the menu price 400
    expect(a?.bonus).toBe(Math.round(((a?.qty ?? 0) * 300 * CATERING_BONUS_PERCENT) / 100))
    expect(a?.dueTick).toBe(CATERING_DUE_TICK)
  })

  it('only some days have an offer (about one in CATERING_DAY_MODULUS)', () => {
    let days = 0
    for (let d = 2; d < 302; d += 1) if (cateringDay(SEED, d)) days += 1
    expect(Math.abs(days - 300 / CATERING_DAY_MODULUS)).toBeLessThan(40)
    const off = buildScene(cateringDayFrom(3) + 1)
    while (cateringDay(SEED, off.day)) off.day += 1
    expect(cateringOffer(off, DEFS)).toBeNull()
  })

  it('needs the restaurant tier and a day after the upgrade day', () => {
    const s = buildScene()
    s.tier = 'stall'
    expect(cateringOffer(s, DEFS)).toBeNull()
    const t = buildScene()
    t.tierDay = t.day
    expect(cateringOffer(t, DEFS)).toBeNull()
    t.tierDay = t.day - 1
    expect(cateringOffer(t, DEFS)).not.toBeNull()
  })

  it('never picks an add-on or an out-of-season dish, and no candidate means no offer', () => {
    const s = buildScene(cateringDayFrom(8)) // summer from day 8: the spring dish is out of season
    expect(s.day).toBeLessThanOrEqual(14)
    s.menu = [{ dish: 'lemonade', price: 250 }]
    expect(cateringOffer(s, DEFS)).toBeNull()
    s.menu = [{ dish: 'lemonade', price: 250 }, { dish: 'roll', price: 500 }]
    expect(cateringOffer(s, DEFS)).toBeNull()
    s.menu = [{ dish: 'roll', price: 500 }, { dish: 'fries', price: 300 }, { dish: 'lemonade', price: 250 }]
    expect(cateringOffer(s, DEFS)?.dish).toBe('fries')
  })
})

describe('setCatering command', () => {
  it('accepts in the build phase, twice is a no-op, cancelling removes it', () => {
    const s = buildScene()
    const a = applyCommand(s, DEFS, { type: 'setCatering', accept: true })
    expect(a.result.ok).toBe(true)
    expect(a.state.catering?.status).toBe('open')
    expect(a.state.catering?.delivered).toBe(0)
    expect(s.catering).toBeUndefined() // the input state is untouched
    const again = applyCommand(a.state, DEFS, { type: 'setCatering', accept: true })
    expect(again.result.ok).toBe(true)
    expect(again.state.catering).toEqual(a.state.catering)
    const cancelled = applyCommand(a.state, DEFS, { type: 'setCatering', accept: false })
    expect(cancelled.result.ok).toBe(true)
    expect(cancelled.state.catering).toBeUndefined()
  })

  it('is rejected outside the build phase and with no offer', () => {
    const s = buildScene()
    for (const phase of ['service', 'summary', 'won'] as const) {
      s.phase = phase
      const out = applyCommand(s, DEFS, { type: 'setCatering', accept: true })
      expect(out.result.ok).toBe(false)
      if (!out.result.ok) expect(out.result.reason).toBe('wrong phase')
    }
    const none = buildScene()
    none.menu = []
    const out = applyCommand(none, DEFS, { type: 'setCatering', accept: true })
    expect(out.result.ok).toBe(false)
    if (!out.result.ok) expect(out.result.reason).toBe('no catering offer')
    expect(setCatering(structuredClone(none), DEFS, true)).toBe('no catering offer')
  })
})

describe('filling the order', () => {
  it('serves walk-ins first: a single copy goes to the waiting customer, not to the order', () => {
    const s = serviceScene(6, 1)
    s.waiting = [walkIn(1)]
    stepCustomers(s, DEFS)
    expect(s.today.served).toBe(1)
    expect(s.catering?.delivered).toBe(0)
    // Two copies: the walk-in gets one, the order the other.
    const t = serviceScene(6, 2)
    t.waiting = [walkIn(1)]
    stepCustomers(t, DEFS)
    expect(t.today.served).toBe(1)
    expect(t.catering?.delivered).toBe(1)
  })

  it('works when nobody waits, pays the reference price per copy and counts in sales but not as served', () => {
    const s = serviceScene(6, 3)
    const money = s.money
    stepCustomers(s, DEFS)
    expect(s.catering?.delivered).toBe(3)
    expect(s.catering?.status).toBe('open')
    expect(s.money).toBe(money + 3 * 300)
    expect(s.today.sales).toBe(3 * 300)
    expect(s.today.served).toBe(0)
    expect(s.totals.served).toBe(0)
    expect(s.today.byDish['fries']).toBeUndefined()
    expect(passOf(s).shelf).toHaveLength(0)
  })

  it('pays the bonus once when the order is complete', () => {
    const s = serviceScene(2, 3)
    const bonus = s.catering?.bonus ?? 0
    const money = s.money
    stepCustomers(s, DEFS)
    expect(s.catering?.status).toBe('done')
    expect(s.catering?.delivered).toBe(2)
    expect(s.money).toBe(money + 2 * 300 + bonus)
    expect(passOf(s).shelf).toHaveLength(1) // the surplus copy stays
    stepCustomers(s, DEFS)
    expect(s.money).toBe(money + 2 * 300 + bonus) // nothing more is paid
    expect(s.events.filter((e) => e.type === 'catering' && e.what === 'done')).toHaveLength(1)
  })

  it('stepCatering without an order changes nothing', () => {
    const s = buildScene()
    s.phase = 'service'
    const before = JSON.stringify(s)
    stepCatering(s)
    expect(JSON.stringify(s)).toBe(before)
  })
})

describe('missed order', () => {
  it('pushes three one-star ratings at the due tick and draws nothing from any stream', () => {
    const s = serviceScene(6, 1)
    s.dayTick = CATERING_DUE_TICK
    const rng = structuredClone(s.rng)
    const ratings = s.ratings.length
    const money = s.money
    stepCatering(s)
    expect(s.catering?.status).toBe('missed')
    expect(s.ratings.slice(-CATERING_MISSED_WEIGHT)).toEqual(new Array<number>(CATERING_MISSED_WEIGHT).fill(CATERING_MISSED_STARS))
    expect(s.ratings.length).toBe(Math.min(ratings + CATERING_MISSED_WEIGHT, 50))
    expect(s.rng).toEqual(rng)
    expect(s.money).toBe(money) // the shelf copy is not taken at or after the due tick
    expect(s.events.filter((e) => e.type === 'catering' && e.what === 'missed')).toHaveLength(1)
    stepCatering(s) // a missed order is not missed twice
    expect(s.ratings.length).toBe(Math.min(ratings + CATERING_MISSED_WEIGHT, 50))
  })

  it('copies delivered before the miss stay paid', () => {
    const s = serviceScene(6, 2)
    stepCustomers(s, DEFS)
    const money = s.money
    s.dayTick = CATERING_DUE_TICK
    stepCustomers(s, DEFS)
    expect(s.catering?.status).toBe('missed')
    expect(s.money).toBe(money)
    expect(s.catering?.delivered).toBe(2)
  })
})

describe('day end', () => {
  it('archives the order in today\'s stats and removes it from the state', () => {
    const s = serviceScene(2, 2)
    stepCustomers(s, DEFS)
    const revenue = s.catering?.revenue ?? 0
    endDay(s, DEFS)
    expect(s.catering).toBeUndefined()
    expect(s.lastDay?.catering).toEqual({ dish: 'fries', qty: 2, delivered: 2, done: true, revenue })
  })

  it('counts a still-open order as missed', () => {
    const s = serviceScene(6, 0)
    const ratings = s.ratings.length
    endDay(s, DEFS)
    expect(s.catering).toBeUndefined()
    expect(s.lastDay?.catering).toEqual({ dish: 'fries', qty: 6, delivered: 0, done: false, revenue: 0 })
    expect(s.ratings.length).toBe(Math.min(ratings + CATERING_MISSED_WEIGHT, 50))
  })

  it('a day without an order has no catering stats', () => {
    const s = buildScene()
    s.phase = 'service'
    endDay(s, DEFS)
    expect(s.lastDay?.catering).toBeUndefined()
  })
})

// Two-dish orders (2026-12-17).
const pairDay = (pair: boolean, from = 3): number => {
  for (let d = from; d < from + 400; d += 1) {
    if (cateringDay(SEED, d) && (hashPair(d) === pair)) return d
  }
  throw new Error('no such day')
}
function hashPair(day: number): boolean {
  const s = buildScene(day)
  s.menu = [{ dish: 'fries', price: 400 }, { dish: 'salad', price: 500 }]
  return cateringOffer(s, DEFS)?.second !== undefined
}

function pairScene(day = pairDay(true)): GameState {
  const s = buildScene(day)
  s.menu = [{ dish: 'fries', price: 400 }, { dish: 'salad', price: 500 }]
  return s
}

/** A pair order in service with `fries` and `salad` copies on the shelf and fixed line amounts 2 and 3. */
function pairService(fries: number, salad: number): GameState {
  const next = applyCommand(pairScene(), DEFS, { type: 'setCatering', accept: true }).state
  next.phase = 'service'
  next.dayTick = 100
  const order = next.catering
  if (order?.second === undefined) throw new Error('not a pair')
  order.dish = 'fries'
  order.qty = 2
  order.pay = 300
  order.second = { dish: 'salad', qty: 3, delivered: 0, pay: 450 }
  order.bonus = 2 * 300 + 3 * 450
  let n = 1000
  passOf(next).shelf = [
    ...Array.from({ length: fries }, () => ({ id: (n += 1), type: 'fries', bornTick: 0 })),
    ...Array.from({ length: salad }, () => ({ id: (n += 1), type: 'salad', bornTick: 0 })),
  ]
  return next
}

describe('two-dish offers', () => {
  it('about one catering day in CATERING_PAIR_MODULUS with two candidates is a pair, and the lines differ and stay in range', () => {
    let days = 0
    let pairs = 0
    for (let d = 2; d < 400; d += 1) {
      if (!cateringDay(SEED, d)) continue
      days += 1
      const s = pairScene(d)
      const o = cateringOffer(s, DEFS)
      expect(o).not.toBeNull()
      if (o?.second === undefined) continue
      pairs += 1
      expect(o.second.dish).not.toBe(o.dish)
      for (const q of [o.qty, o.second.qty]) {
        expect(q).toBeGreaterThanOrEqual(CATERING_PAIR_QTY_MIN)
        expect(q).toBeLessThanOrEqual(CATERING_PAIR_QTY_MAX)
      }
      const ref = (id: string): number => DEFS.dishes[id].refPrice
      expect(o.pay).toBe(ref(o.dish))
      expect(o.second.pay).toBe(ref(o.second.dish))
      expect(o.bonus).toBe(o.qty * ref(o.dish) + o.second.qty * ref(o.second.dish))
      expect(cateringOffer(structuredClone(s), DEFS)).toEqual(o)
    }
    expect(Math.abs(pairs - days / CATERING_PAIR_MODULUS)).toBeLessThan(days * 0.2)
  })

  it('a single candidate never makes a pair, and the single order has no second line', () => {
    for (let d = 2; d < 200; d += 1) {
      if (!cateringDay(SEED, d)) continue
      expect(cateringOffer(buildScene(d), DEFS)?.second).toBeUndefined()
    }
  })

  it('accepting freezes both lines; the order starts with delivered 0 on each', () => {
    const out = applyCommand(pairScene(), DEFS, { type: 'setCatering', accept: true })
    expect(out.state.catering?.second?.delivered).toBe(0)
    expect(out.state.catering?.second?.pay).toBeGreaterThan(0)
  })
})

describe('filling a two-dish order', () => {
  it('fills line 1 and line 2, pays each line its own price and the bonus once when both are full', () => {
    const s = pairService(2, 3)
    const money = s.money
    stepCustomers(s, DEFS)
    expect(s.catering?.status).toBe('done')
    expect(s.money).toBe(money + 2 * 300 + 3 * 450 + (2 * 300 + 3 * 450))
    expect(s.today.served).toBe(0)
    stepCustomers(s, DEFS)
    expect(s.events.filter((e) => e.type === 'catering' && e.what === 'done')).toHaveLength(1)
    const delivered = s.events.filter((e) => e.type === 'catering' && e.what === 'delivered')
    expect(delivered.map((e) => (e.type === 'catering' ? e.dish : ''))).toEqual(['fries', 'salad'])
  })

  it('one full line alone does not complete the order or pay the bonus', () => {
    const s = pairService(2, 1)
    const money = s.money
    stepCustomers(s, DEFS)
    expect(s.catering?.status).toBe('open')
    expect(s.catering?.delivered).toBe(2)
    expect(s.catering?.second?.delivered).toBe(1)
    expect(s.money).toBe(money + 2 * 300 + 450)
    passOf(s).shelf = [{ id: 5000, type: 'salad', bornTick: 0 }, { id: 5001, type: 'salad', bornTick: 0 }]
    stepCustomers(s, DEFS)
    expect(s.catering?.status).toBe('done')
  })

  it('a line short at the deadline misses the order once, delivered copies stay paid, and the day summary has both lines', () => {
    const s = pairService(2, 1)
    stepCustomers(s, DEFS)
    const money = s.money
    const ratings = s.ratings.length
    s.dayTick = CATERING_DUE_TICK
    stepCustomers(s, DEFS)
    expect(s.catering?.status).toBe('missed')
    expect(s.money).toBe(money)
    expect(s.ratings.length).toBe(Math.min(ratings + CATERING_MISSED_WEIGHT, 50))
    endDay(s, DEFS)
    expect(s.catering).toBeUndefined()
    expect(s.lastDay?.catering).toEqual({
      dish: 'fries',
      qty: 2,
      delivered: 2,
      done: false,
      revenue: 2 * 300 + 450,
      second: { dish: 'salad', qty: 3, delivered: 1 },
    })
  })
})

describe('nextCateringDay', () => {
  it('is the first catering day after the current day and after the upgrade day, or null', () => {
    const s = buildScene(3)
    const next = nextCateringDay(s)
    expect(next).not.toBeNull()
    expect(next ?? 0).toBeGreaterThan(3)
    expect(cateringDay(SEED, next ?? 0)).toBe(true)
    for (let d = 4; d < (next ?? 0); d += 1) expect(cateringDay(SEED, d)).toBe(false)
    s.tierDay = (next ?? 0) // the upgrade day itself never has an offer
    expect(nextCateringDay(s)).not.toBe(next)
    expect(nextCateringDay(s, 0)).toBeNull()
  })
})
