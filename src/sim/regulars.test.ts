// Tests for regulars (GAME_DESIGN 6.8): who wins one and when, the four visit results, the streak, names and
// arrival ticks, and that the stall, branch test days and the arrivals stream are untouched.

import { describe, expect, it } from 'vitest'
import { blueprintOf } from './blueprint.ts'
import { branchDayResult } from './branches.ts'
import { area, DEFS as CHAIN_DEFS, friesKitchen } from './chainKit.ts'
import {
  REGULAR_ARRIVE_FROM,
  REGULAR_ARRIVE_SPAN,
  REGULAR_ID_OFFSET,
  REGULAR_PATIENCE,
  WAITING_CAP,
} from './constants.ts'
import { stepCustomers } from './customers.ts'
import { endDay } from './day.ts'
import { createGame } from './game.ts'
import { closeRegulars, joinCandidate, noteFiveStar, regularArrivalTick, regularBudget, regularProblem, stepRegulars } from './regulars.ts'
import type { Customer, Defs, GameState, Regular } from './types.ts'

const dish = (id: string, refPrice: number, extra: object = {}) => ({
  id,
  name: id,
  emoji: '',
  refPrice,
  popularity: 3,
  startsUnlocked: false,
  unlockCost: 0,
  requiresTier: 'restaurant' as const,
  ...extra,
})

const DEFS = {
  items: {},
  buildings: {},
  stationRecipes: [],
  dishes: {
    fries: dish('fries', 300),
    salad: dish('salad', 450),
    soup: dish('soup', 400),
    rice: dish('rice', 500),
    burger: dish('burger', 600),
    toast: dish('toast', 200),
    pumpkinSoup: dish('pumpkinSoup', 500, { season: 'autumn' }),
    lemonade: dish('lemonade', 150, { addOn: true }),
  },
  upgrades: [
    { id: 'plates', name: 'Plates', emoji: '', cost: 1, requiresTier: 'restaurant', effect: { budgetPercent: 15 } },
    { id: 'music', name: 'Music', emoji: '', cost: 1, requiresTier: 'restaurant', effect: { patiencePercent: 25 } },
  ],
  prestige: [{ tier: 1, name: 'Gold', cost: 1, rentPercent: 100, pointsPercent: 100, ruleSlots: 2, branchMax: 3, patienceDelta: -20 }],
  regularNames: ['Ann', 'Bo', 'Cy', 'Di', 'Ed', 'Fay'],
} as unknown as Defs

const MENU = ['fries', 'salad', 'soup', 'rice', 'burger', 'toast', 'pumpkinSoup', 'lemonade']

/** A restaurant mid-service. Nothing is unlocked, so no random customer can want a dish: only regulars arrive. */
function restaurant(regulars?: Regular[]): GameState {
  const s = createGame(DEFS, 'demo')
  s.tier = 'restaurant'
  s.day = 12
  s.phase = 'service'
  s.unlocked = []
  s.menu = MENU.map((d) => ({ dish: d, price: DEFS.dishes[d].refPrice }))
  if (regulars !== undefined) s.regulars = regulars
  return s
}

const regular = (over: Partial<Regular> = {}): Regular => ({ id: 5, name: 'Ann', dish: 'fries', hearts: 2, ...over })

/** Run the customer logic at `dayTick`. */
function at(s: GameState, dayTick: number): void {
  s.dayTick = dayTick
  s.tick = 10_000 + dayTick
  stepCustomers(s, DEFS)
}

const arrival = (s: GameState, id = 5): number => regularArrivalTick(s.seed, id, s.day)

function shelve(s: GameState, type: string): void {
  const pass = Object.values(s.buildings).find((b) => b.kind === 'pass')
  if (pass === undefined || pass.kind !== 'pass') throw new Error('no pass')
  pass.shelf.push({ id: 1, type, bornTick: 0 })
}

/** Day end with these 5-star plates. */
function close(s: GameState, fiveStar: Record<string, number>): GameState {
  s.today.fiveStar = fiveStar
  closeRegulars(s, DEFS)
  return s
}

describe('joining', () => {
  it('takes 8 five-star plates', () => {
    expect(close(restaurant(), { fries: 7 }).regulars).toBeUndefined()
    const s = close(restaurant(), { fries: 8 })
    expect(s.regulars).toEqual([{ id: 12, name: expect.any(String), dish: 'fries', hearts: 2 }])
    expect(s.today.regularJoined).toEqual({ id: 12, name: s.regulars?.[0].name, dish: 'fries' })
  })
  it('wins at most one a night: most plates first, ties to menu order', () => {
    expect(close(restaurant(), { fries: 9, salad: 11 }).regulars?.map((r) => r.dish)).toEqual(['salad'])
    expect(close(restaurant(), { salad: 9, fries: 9 }).regulars?.map((r) => r.dish)).toEqual(['fries'])
  })
  it('never gives a dish a second regular, and stops at five', () => {
    const s = close(restaurant([regular()]), { fries: 30, salad: 8 })
    expect(s.regulars?.map((r) => r.dish)).toEqual(['fries', 'salad'])
    const full = ['fries', 'salad', 'soup', 'rice', 'burger'].map((d, i) => regular({ id: i + 1, name: `n${i}`, dish: d }))
    const t = close(restaurant(full), { toast: 20 })
    expect(t.regulars).toHaveLength(5)
    expect(t.today.regularJoined).toBeUndefined()
  })
  it('ignores seasonal dishes, add-ons and dishes off the menu', () => {
    expect(close(restaurant(), { pumpkinSoup: 20, lemonade: 20 }).regulars).toBeUndefined()
    const s = restaurant()
    s.menu = s.menu.filter((m) => m.dish !== 'fries')
    expect(close(s, { fries: 20 }).regulars).toBeUndefined()
  })
  it('reports the best candidate whatever the plate count', () => {
    const s = restaurant([regular()])
    expect(joinCandidate(s, DEFS, { fiveStar: { fries: 9, soup: 6 } })).toEqual({ dish: 'soup', plates: 6 })
    expect(joinCandidate(s, DEFS, { fiveStar: {} })).toBeNull()
    expect(joinCandidate(s, DEFS, null)).toBeNull()
  })
  it('counts only 5-star plates of ordinary restaurant customers, without seasonal dishes', () => {
    const c: Customer = { id: 1, arriveTick: 0, prefs: ['fries'], budget: 400, patience: 300, dish: 'fries', price: 300 }
    const s = restaurant()
    noteFiveStar(s, DEFS, c, 4)
    noteFiveStar(s, DEFS, { ...c, critic: true }, 5)
    noteFiveStar(s, DEFS, { ...c, regular: 5 }, 5)
    noteFiveStar(s, DEFS, { ...c, dish: 'pumpkinSoup' }, 5)
    expect(s.today.fiveStar).toBeUndefined()
    noteFiveStar(s, DEFS, c, 5)
    noteFiveStar(s, DEFS, c, 5)
    expect(s.today.fiveStar).toEqual({ fries: 2 })
    const stall = restaurant()
    stall.tier = 'stall'
    noteFiveStar(stall, DEFS, c, 5)
    expect(stall.today.fiveStar).toBeUndefined()
  })
  it('counts the plates served at the pass', () => {
    const s = restaurant()
    s.waiting = [{ id: 1, arriveTick: 10_000, prefs: ['fries'], budget: 400, patience: 300, dish: 'fries', price: 300 }]
    shelve(s, 'fries')
    at(s, 0)
    expect(s.today.fiveStar).toEqual({ fries: 1 })
  })
  it('is settled by the day end', () => {
    const s = restaurant()
    s.today.fiveStar = { salad: 8 }
    endDay(s, DEFS)
    expect(s.regulars?.map((r) => r.dish)).toEqual(['salad'])
    expect(s.lastDay?.regularJoined?.dish).toBe('salad')
  })
})

describe('visits', () => {
  it('happy: a tip for the hearts held before, one more heart, an ordinary rating', () => {
    const s = restaurant([regular()])
    const money = s.money
    at(s, arrival(s))
    expect(s.waiting).toEqual([
      {
        id: REGULAR_ID_OFFSET + 5,
        arriveTick: s.tick,
        prefs: ['fries'],
        budget: 390,
        patience: REGULAR_PATIENCE,
        dish: 'fries',
        price: 300,
        regular: 5,
      },
    ])
    expect(s.today.customers).toBe(1)
    const ratings = [...s.ratings]
    shelve(s, 'fries')
    at(s, arrival(s) + 1)
    expect(s.today.regulars).toEqual([{ id: 5, name: 'Ann', dish: 'fries', result: 'happy', stars: 5, tip: 200, hearts: 3 }])
    expect(s.money).toBe(money + 500)
    expect(s.today.sales).toBe(500)
    expect(s.today.byDish.fries).toEqual({ served: 1, lost: 0, sales: 500 })
    expect(s.today.tips).toBeUndefined()
    expect(s.today.fiveStar).toBeUndefined()
    expect(s.ratings.slice(0, -1)).toEqual(ratings.slice(-(s.ratings.length - 1)))
    expect(s.ratings.at(-1)).toBe(5)
    expect(s.regulars?.[0].hearts).toBe(3)
  })
  it('keeps hearts at 5', () => {
    const s = restaurant([regular({ hearts: 5 })])
    at(s, arrival(s))
    shelve(s, 'fries')
    at(s, arrival(s) + 1)
    expect(s.today.regulars?.[0]).toMatchObject({ result: 'happy', tip: 500, hearts: 5 })
  })
  it('unhappy: served late, no heart change and no tip', () => {
    const s = restaurant([regular()])
    at(s, arrival(s))
    shelve(s, 'fries')
    at(s, arrival(s) + 250)
    expect(s.today.regulars?.[0]).toMatchObject({ result: 'unhappy', stars: 3, tip: 0, hearts: 2 })
    expect(s.today.sales).toBe(300)
  })
  it('lost: patience runs out, one heart less and a 1-star rating', () => {
    const s = restaurant([regular()])
    at(s, arrival(s))
    at(s, arrival(s) + REGULAR_PATIENCE)
    expect(s.waiting).toEqual([])
    expect(s.today.regulars).toEqual([{ id: 5, name: 'Ann', dish: 'fries', result: 'lost', tip: 0, hearts: 1 }])
    expect(s.today.lostPatience).toBe(1)
    expect(s.ratings.at(-1)).toBe(1)
  })
  it('home: off the menu or above budget costs a heart, with no customer and no rating', () => {
    for (const price of [null, 391]) {
      const s = restaurant([regular()])
      s.menu = s.menu.filter((m) => m.dish !== 'fries')
      if (price !== null) s.menu.push({ dish: 'fries', price })
      const ratings = [...s.ratings]
      expect(regularProblem(s, DEFS, s.regulars![0])).toBe(price === null ? 'offMenu' : 'tooDear')
      at(s, arrival(s))
      expect(s.waiting).toEqual([])
      expect(s.today.customers).toBe(0)
      expect(s.ratings).toEqual(ratings)
      expect(s.today.regulars).toEqual([{ id: 5, name: 'Ann', dish: 'fries', result: 'home', tip: 0, hearts: 1 }])
    }
    const ok = restaurant([regular()])
    ok.menu = [{ dish: 'fries', price: 390 }]
    expect(regularProblem(ok, DEFS, ok.regulars![0])).toBeNull()
    ok.upgrades = ['plates']
    expect(regularBudget(ok, DEFS, 'fries')).toBe(449)
  })
  it('scales patience with Music and Gold', () => {
    const s = restaurant([regular()])
    s.upgrades = ['music']
    s.prestige = 1
    at(s, arrival(s))
    expect(s.waiting[0].patience).toBe(315)
  })
  it('is admitted when the queue is full', () => {
    const s = restaurant([regular()])
    const tick = arrival(s)
    s.waiting = Array.from({ length: WAITING_CAP.restaurant }, (_, i) => ({
      id: i,
      arriveTick: 10_000 + tick,
      prefs: ['salad'],
      budget: 600,
      patience: 300,
      dish: 'salad',
      price: 450,
    }))
    at(s, tick)
    expect(s.waiting).toHaveLength(WAITING_CAP.restaurant + 1)
  })
  it('leaves at day end with no hearts left', () => {
    const s = restaurant([regular({ hearts: 1 })])
    at(s, arrival(s))
    at(s, arrival(s) + REGULAR_PATIENCE)
    expect(s.regulars?.[0].hearts).toBe(0)
    endDay(s, DEFS)
    expect(s.regulars).toBeUndefined()
  })
})

describe('streak', () => {
  const three = (): Regular[] => ['fries', 'salad', 'soup'].map((d, i) => regular({ id: i + 1, name: `n${i}`, dish: d }))
  const visits = (s: GameState, results: ('happy' | 'lost')[]) =>
    (s.today.regulars = results.map((result, i) => ({ id: i + 1, name: `n${i}`, dish: 'fries', result, tip: 0, hearts: 3 })))
  const withYesterday = (regulars: Regular[], results: ('happy' | 'lost')[]): GameState => {
    const s = restaurant(regulars)
    s.lastDay = { ...s.today, regularStreak: 2 }
    visits(s, results)
    closeRegulars(s, DEFS)
    return s
  }
  it('counts a day on which three or more regulars were all happy', () => {
    expect(withYesterday(three(), ['happy', 'happy', 'happy']).today.regularStreak).toBe(3)
  })
  it('resets on a missed visit, an unhappy one or fewer than three regulars', () => {
    expect(withYesterday(three(), ['happy', 'happy', 'lost']).today.regularStreak).toBeUndefined()
    expect(withYesterday(three(), ['happy', 'happy']).today.regularStreak).toBeUndefined()
    expect(withYesterday(three().slice(0, 2), ['happy', 'happy']).today.regularStreak).toBeUndefined()
  })
})

describe('names and arrival ticks', () => {
  it('keeps names unique', () => {
    const s = restaurant()
    for (const [i, d] of ['fries', 'salad', 'soup', 'rice', 'burger'].entries()) {
      s.day = 12 + i * 6 // six days apart is the same start in a list of six names
      close(s, { [d]: 8 })
    }
    expect(new Set(s.regulars?.map((r) => r.name)).size).toBe(5)
  })
  it('falls back to a number without names', () => {
    const s = restaurant()
    s.today.fiveStar = { fries: 8 }
    closeRegulars(s, { ...DEFS, regularNames: undefined })
    expect(s.regulars?.[0].name).toBe('Regular 12')
  })
  it('arrives between the first and last tick', () => {
    for (let day = 1; day < 500; day += 1) {
      const t = regularArrivalTick('demo', 5, day)
      expect(t).toBeGreaterThanOrEqual(REGULAR_ARRIVE_FROM)
      expect(t).toBeLessThan(REGULAR_ARRIVE_FROM + REGULAR_ARRIVE_SPAN)
    }
  })
})

describe('what stays untouched', () => {
  it('draws nothing from the arrivals stream', () => {
    const s = restaurant([regular()])
    const rng = structuredClone(s.rng)
    s.dayTick = arrival(s)
    stepRegulars(s, DEFS)
    expect(s.waiting).toHaveLength(1)
    expect(s.rng).toEqual(rng)
  })
  it('gives a stall run none of the new fields', () => {
    const s = restaurant()
    s.tier = 'stall'
    s.waiting = [{ id: 1, arriveTick: 10_000, prefs: ['fries'], budget: 400, patience: 300, dish: 'fries', price: 300 }]
    shelve(s, 'fries')
    at(s, 0)
    expect(s.today).not.toHaveProperty('fiveStar')
    endDay(s, DEFS)
    expect(s.regulars).toBeUndefined()
    for (const key of ['regulars', 'regularJoined', 'regularStreak']) expect(s.lastDay).not.toHaveProperty(key)
  })
  it('leaves a branch test day as it was before regulars (numbers from c3101b8)', () => {
    const result = branchDayResult(blueprintOf(friesKitchen(), CHAIN_DEFS), area(140), { seed: 'pin', day: 10, ratings: new Array<number>(50).fill(5) }, CHAIN_DEFS)
    expect(result).toEqual({ profit: 10260, sales: 11400, served: 38, customers: 139 })
  })
})
