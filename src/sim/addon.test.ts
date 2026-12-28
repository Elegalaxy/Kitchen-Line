// Tests for the add-on (drink) sale rule (drinks pack, GAME_DESIGN 6.1 and 6.2). Fixtures are inline Defs (sim tests may
// import only vitest and src/sim). Checked: a served customer takes the first menu drink on the same pass's shelf when the
// pure hash says so and the budget after the dish covers the price, the drink is paid and leaves the shelf, the day stats
// and the event, no drink on the shelf or not on the menu means nothing happens, critics are not offered, the drink cap
// is separate from the dish cap, and no random stream moves. Sides (2026-12-07): offered after the drink, one of each at most,
// from the budget left after dish and drink, with their own cap of 1; without a side nothing changes.

import { describe, expect, it } from 'vitest'
import { applyCommand } from './commands.ts'
import { ADDON_PERCENT, DESSERT_MENU_CAP, DESSERT_PERCENT, DRINK_MENU_CAP, MENU_CAP, SIDE_MENU_CAP } from './constants.ts'
import { stepCustomers, takesAddOn } from './customers.ts'
import { createGame } from './game.ts'
import { runTicks } from './tick.ts'
import type { Building, BuildingDef, BuildingKind, Customer, Defs, DishDef, GameState } from './types.ts'

function b(kind: BuildingKind, cost: number, extra: Partial<BuildingDef> = {}): BuildingDef {
  return { kind, name: kind, emoji: '?', cost, requiresTier: 'stall', tiles: 1, placeable: true, ...extra }
}

function dish(id: string, refPrice: number, extra: Partial<DishDef> = {}): DishDef {
  return { id, name: id, emoji: '', refPrice, popularity: 2, startsUnlocked: true, unlockCost: 0, ...extra }
}

const DISH_IDS = ['d1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7']
const DEFS: Defs = {
  items: {
    fries: { id: 'fries', name: 'Fries', emoji: '', kind: 'dish' },
    lemonade: { id: 'lemonade', name: 'Lemonade', emoji: '', kind: 'dish' },
    smoothie: { id: 'smoothie', name: 'Smoothie', emoji: '', kind: 'dish' },
    cola: { id: 'cola', name: 'Cola', emoji: '', kind: 'dish' },
    bread: { id: 'bread', name: 'Bread', emoji: '', kind: 'dish' },
    olives: { id: 'olives', name: 'Olives', emoji: '', kind: 'dish' },
    iceCream: { id: 'iceCream', name: 'Ice cream', emoji: '', kind: 'dish' },
    sundae: { id: 'sundae', name: 'Sundae', emoji: '', kind: 'dish' },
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
    smoothie: dish('smoothie', 400, { addOn: true }),
    cola: dish('cola', 200, { addOn: true }),
    bread: dish('bread', 300, { addOn: true, side: true }),
    olives: dish('olives', 200, { addOn: true, side: true }),
    iceCream: dish('iceCream', 150, { addOn: true, dessert: true }),
    sundae: dish('sundae', 250, { addOn: true, dessert: true }),
    ...Object.fromEntries(DISH_IDS.map((id) => [id, dish(id, 300)])),
  },
}

const SEED = 'addon'
const PRICE = { fries: 300, lemonade: 250, smoothie: 400 }

function passOf(s: GameState): Extract<Building, { kind: 'pass' }> {
  const p = Object.values(s.buildings).find((x) => x.kind === 'pass')
  if (p === undefined || p.kind !== 'pass') throw new Error('no pass')
  return p
}

function customer(id: number, extra: Partial<Customer> = {}): Customer {
  return { id, arriveTick: 0, prefs: ['fries'], budget: 1000, patience: 600, dish: 'fries', price: PRICE.fries, ...extra }
}

/** A restaurant mid-service with fries and the given drinks on the menu and on the shelf, and one waiting fries customer. */
function scene(c: Customer, menuDrinks: string[], shelfDrinks: string[]): GameState {
  const s = createGame(DEFS, SEED)
  s.tier = 'restaurant'
  s.phase = 'service'
  s.day = 3
  s.menu = [{ dish: 'fries', price: PRICE.fries }, ...menuDrinks.map((d) => ({ dish: d, price: DEFS.dishes[d].refPrice }))]
  s.waiting = [c]
  let n = 1000
  const item = (type: string) => ({ id: (n += 1), type, bornTick: 0 })
  passOf(s).shelf = [item('fries'), ...shelfDrinks.map(item)]
  return s
}

/** The first customer id (from 1) whose hash takes (or refuses) `dishId` on day 3. */
function idWhere(dishId: string, takes: boolean): number {
  for (let id = 1; id < 1000; id += 1) if (takesAddOn(SEED, dishId, 3, id) === takes) return id
  throw new Error('no id')
}

describe('takesAddOn', () => {
  it('is a pure hash: same inputs, same answer, and about ADDON_PERCENT of customers take a drink', () => {
    expect(takesAddOn(SEED, 'lemonade', 3, 17)).toBe(takesAddOn(SEED, 'lemonade', 3, 17))
    let taken = 0
    for (let id = 0; id < 2000; id += 1) if (takesAddOn(SEED, 'lemonade', 3, id)) taken += 1
    expect(Math.abs(taken / 20 - ADDON_PERCENT)).toBeLessThan(5)
  })
})

describe('add-on sale', () => {
  it('a taking customer buys the drink on top of the dish: paid, off the shelf, in the stats and the event', () => {
    const s = scene(customer(idWhere('lemonade', true)), ['lemonade'], ['lemonade'])
    const money = s.money
    stepCustomers(s, DEFS)
    expect(s.money).toBe(money + PRICE.fries + PRICE.lemonade)
    expect(s.today.served).toBe(1)
    expect(s.today.sales).toBe(PRICE.fries + PRICE.lemonade)
    expect(s.today.addOnsSold).toBe(1)
    expect(s.today.addOnRevenue).toBe(PRICE.lemonade)
    expect(s.today.byDish['lemonade']).toBeUndefined()
    expect(passOf(s).shelf.map((i) => i.type)).toEqual([])
    expect(s.events).toContainEqual({ type: 'addOnSold', tick: s.tick, dish: 'lemonade', price: PRICE.lemonade })
  })

  it('a drink on another pass is sold too, and the pass where the customer was served is checked first', () => {
    const taker = idWhere('lemonade', true)
    // Drink only on a second pass: still sold.
    const s = scene(customer(taker), ['lemonade'], [])
    const first = passOf(s)
    const second = structuredClone(first)
    second.id = 900
    second.shelf = [{ id: 2001, type: 'lemonade', bornTick: 0 }]
    s.buildings[900] = second
    stepCustomers(s, DEFS)
    expect(s.today.addOnsSold).toBe(1)
    expect(s.buildings[900] !== undefined && s.buildings[900].kind === 'pass' && s.buildings[900].shelf).toEqual([])
    // Drink on both passes, customer served at the second one: that pass gives it up, the first keeps its own.
    const t = scene(customer(taker), ['lemonade'], ['lemonade'])
    const a = passOf(t)
    const b2 = structuredClone(a)
    b2.id = 900
    b2.shelf = [
      { id: 2002, type: 'fries', bornTick: 0 },
      { id: 2003, type: 'lemonade', bornTick: 0 },
    ]
    a.shelf = [{ id: 2004, type: 'lemonade', bornTick: 0 }]
    t.buildings[900] = b2
    stepCustomers(t, DEFS)
    expect(a.shelf.map((i) => i.type)).toEqual(['lemonade'])
    expect(b2.shelf.map((i) => i.type)).toEqual([])
  })

  it('a refusing customer leaves the drink on the shelf', () => {
    const s = scene(customer(idWhere('lemonade', false)), ['lemonade'], ['lemonade'])
    stepCustomers(s, DEFS)
    expect(s.today.served).toBe(1)
    expect(s.today.addOnsSold).toBeUndefined()
    expect(passOf(s).shelf.map((i) => i.type)).toEqual(['lemonade'])
  })

  it('the budget left after the dish must cover the drink price', () => {
    const id = idWhere('lemonade', true)
    const poor = scene(customer(id, { budget: 300 + 249 }), ['lemonade'], ['lemonade'])
    stepCustomers(poor, DEFS)
    expect(poor.today.addOnsSold).toBeUndefined()
    expect(passOf(poor).shelf).toHaveLength(1)
    const exact = scene(customer(id, { budget: 300 + 250 }), ['lemonade'], ['lemonade'])
    stepCustomers(exact, DEFS)
    expect(exact.today.addOnsSold).toBe(1)
  })

  it('does nothing with no drink on the shelf, or when the drink is not on the menu', () => {
    const id = idWhere('lemonade', true)
    const none = scene(customer(id), ['lemonade'], [])
    stepCustomers(none, DEFS)
    expect(none.today.addOnsSold).toBeUndefined()
    const off = scene(customer(id), [], ['lemonade'])
    stepCustomers(off, DEFS)
    expect(off.today.addOnsSold).toBeUndefined()
    expect(passOf(off).shelf.map((i) => i.type)).toEqual(['lemonade'])
  })

  it('offers only the first menu drink that is on the shelf, and one drink at most', () => {
    // Menu order lemonade, smoothie; both on the shelf: only the lemonade is offered, even for a customer who would take the smoothie.
    const id = idWhere('lemonade', false)
    const s = scene(customer(id), ['lemonade', 'smoothie'], ['smoothie', 'lemonade'])
    stepCustomers(s, DEFS)
    expect(s.today.addOnsSold).toBeUndefined()
    // Only the smoothie is on the shelf: it is offered.
    const take = idWhere('smoothie', true)
    const t = scene(customer(take), ['lemonade', 'smoothie'], ['smoothie'])
    stepCustomers(t, DEFS)
    expect(t.today.addOnsSold).toBe(1)
    expect(t.today.addOnRevenue).toBe(PRICE.smoothie)
  })

  it('a critic is not offered a drink', () => {
    const s = scene(customer(idWhere('lemonade', true), { critic: true }), ['lemonade'], ['lemonade'])
    stepCustomers(s, DEFS)
    expect(s.today.served).toBe(1)
    expect(s.today.addOnsSold).toBeUndefined()
  })

  it('a drink on the shelf moves no random stream and changes no arrival', () => {
    const run = (drink: boolean): GameState => {
      const s = createGame(DEFS, SEED)
      s.tier = 'restaurant'
      s.phase = 'service'
      s.menu = [{ dish: 'fries', price: 300 }, { dish: 'lemonade', price: 250 }]
      if (drink) passOf(s).shelf = [{ id: 5000, type: 'lemonade', bornTick: 0 }]
      return runTicks(s, DEFS, 400)
    }
    const a = run(false)
    const c = run(true)
    expect(c.rng).toEqual(a.rng)
    expect(c.today.customers).toBe(a.today.customers)
  })
})

describe('side add-on', () => {
  /** A customer id whose hash takes (or refuses) each of the two dishes on day 3. */
  function idFor(drink: boolean, side: boolean): number {
    for (let id = 1; id < 5000; id += 1) {
      if (takesAddOn(SEED, 'lemonade', 3, id) === drink && takesAddOn(SEED, 'bread', 3, id) === side) return id
    }
    throw new Error('no id')
  }
  const sold = (s: GameState): string[] => s.events.flatMap((e) => (e.type === 'addOnSold' ? [e.dish] : []))

  it('is offered after the drink: one of each at most, drink first', () => {
    // The side is first on the menu and on the shelf; the drink is still sold first.
    const s = scene(customer(idFor(true, true), { budget: 5000 }), ['bread', 'lemonade'], ['bread', 'bread', 'lemonade', 'lemonade'])
    stepCustomers(s, DEFS)
    expect(sold(s)).toEqual(['lemonade', 'bread'])
    expect(s.today.addOnsSold).toBe(2)
    expect(s.today.addOnRevenue).toBe(PRICE.lemonade + 300)
    expect(passOf(s).shelf.map((i) => i.type)).toEqual(['bread', 'lemonade'])
  })

  it('is sold without a drink, and a refused drink does not stop it', () => {
    const alone = scene(customer(idFor(true, true)), ['bread'], ['bread'])
    stepCustomers(alone, DEFS)
    expect(sold(alone)).toEqual(['bread'])
    const refused = scene(customer(idFor(false, true)), ['lemonade', 'bread'], ['lemonade', 'bread'])
    stepCustomers(refused, DEFS)
    expect(sold(refused)).toEqual(['bread'])
  })

  it('must fit the budget left after the dish and the drink', () => {
    const id = idFor(true, true)
    const short = scene(customer(id, { budget: PRICE.fries + PRICE.lemonade + 299 }), ['lemonade', 'bread'], ['lemonade', 'bread'])
    stepCustomers(short, DEFS)
    expect(sold(short)).toEqual(['lemonade'])
    const exact = scene(customer(id, { budget: PRICE.fries + PRICE.lemonade + 300 }), ['lemonade', 'bread'], ['lemonade', 'bread'])
    stepCustomers(exact, DEFS)
    expect(sold(exact)).toEqual(['lemonade', 'bread'])
  })

  it('is not offered to a critic', () => {
    const s = scene(customer(idFor(true, true), { critic: true }), ['bread'], ['bread'])
    stepCustomers(s, DEFS)
    expect(sold(s)).toEqual([])
  })

  it('without a side on the menu the events are the same as with no side at all', () => {
    const id = idFor(true, true)
    const a = scene(customer(id), ['lemonade'], ['lemonade'])
    const c = scene(customer(id), ['lemonade'], ['lemonade', 'bread'])
    stepCustomers(a, DEFS)
    stepCustomers(c, DEFS)
    expect(c.events).toEqual(a.events)
    expect(passOf(c).shelf.map((i) => i.type)).toEqual(['bread'])
  })
})

describe('dessert add-on', () => {
  /** A customer id whose hash takes (or refuses) the drink, the side and the dessert on day 3. */
  function idFor(drink: boolean, side: boolean, dessert: boolean): number {
    for (let id = 1; id < 20000; id += 1) {
      if (takesAddOn(SEED, 'lemonade', 3, id) === drink && takesAddOn(SEED, 'bread', 3, id) === side && takesAddOn(SEED, 'iceCream', 3, id) === dessert) return id
    }
    throw new Error('no id')
  }
  const sold = (s: GameState): string[] => s.events.flatMap((e) => (e.type === 'addOnSold' ? [e.dish] : []))
  const ALL = ['iceCream', 'bread', 'lemonade']
  const SHELF = ['iceCream', 'iceCream', 'bread', 'bread', 'lemonade', 'lemonade']

  it('is offered after the drink and the side: one of each group at most, in that order', () => {
    // The dessert is first on the menu and on the shelf; it is still sold last.
    const s = scene(customer(idFor(true, true, true), { budget: 5000 }), ALL, SHELF)
    stepCustomers(s, DEFS)
    expect(sold(s)).toEqual(['lemonade', 'bread', 'iceCream'])
    expect(s.today.addOnsSold).toBe(3)
    expect(s.today.addOnRevenue).toBe(PRICE.lemonade + 300 + 150)
    expect(passOf(s).shelf.map((i) => i.type)).toEqual(['iceCream', 'bread', 'lemonade'])
  })

  it('only the first dessert on the menu is offered', () => {
    const s = scene(customer(idFor(false, false, true), { budget: 5000 }), ['iceCream', 'sundae'], ['sundae', 'iceCream'])
    stepCustomers(s, DEFS)
    expect(sold(s)).toEqual(['iceCream'])
  })

  it('each group is decided on its own: a refused drink or side does not stop the dessert', () => {
    for (const [d, sd] of [[false, false], [true, false], [false, true]] as const) {
      const s = scene(customer(idFor(d, sd, true), { budget: 5000 }), ALL, SHELF)
      stepCustomers(s, DEFS)
      expect(sold(s).includes('iceCream')).toBe(true)
      expect(sold(s).includes('lemonade')).toBe(d)
      expect(sold(s).includes('bread')).toBe(sd)
    }
    // A dessert is never refused by the hash (DESSERT_PERCENT), whoever the customer is.
    for (let id = 1; id < 500; id += 1) expect(takesAddOn(SEED, 'iceCream', 3, id, DESSERT_PERCENT)).toBe(true)
  })

  it('must fit the budget left after the dish, the drink and the side', () => {
    const id = idFor(true, true, true)
    const base = PRICE.fries + PRICE.lemonade + 300
    const short = scene(customer(id, { budget: base + 149 }), ALL, SHELF)
    stepCustomers(short, DEFS)
    expect(sold(short)).toEqual(['lemonade', 'bread'])
    const exact = scene(customer(id, { budget: base + 150 }), ALL, SHELF)
    stepCustomers(exact, DEFS)
    expect(sold(exact)).toEqual(['lemonade', 'bread', 'iceCream'])
  })

  it('is not offered to a critic and draws nothing from any stream', () => {
    const s = scene(customer(idFor(true, true, true), { critic: true }), ALL, SHELF)
    stepCustomers(s, DEFS)
    expect(sold(s)).toEqual([])
    // The same arrivals draws with and without a dessert on the menu: the offer is a pure hash.
    const withDessert = scene(customer(idFor(true, true, true), { budget: 5000 }), ALL, SHELF)
    const without = scene(customer(idFor(true, true, true), { budget: 5000 }), ['bread', 'lemonade'], SHELF)
    stepCustomers(withDessert, DEFS)
    stepCustomers(without, DEFS)
    expect(withDessert.rng).toEqual(without.rng)
  })

  it('without a dessert on the menu the events are the same as with no dessert at all', () => {
    const id = idFor(true, true, true)
    const a = scene(customer(id), ['lemonade', 'bread'], ['lemonade', 'bread'])
    const c = scene(customer(id), ['lemonade', 'bread'], ['lemonade', 'bread', 'iceCream'])
    stepCustomers(a, DEFS)
    stepCustomers(c, DEFS)
    expect(c.events).toEqual(a.events)
    expect(passOf(c).shelf.map((i) => i.type)).toEqual(['iceCream'])
  })
})

describe('menu caps', () => {
  function restaurant(): GameState {
    const s = createGame(DEFS, SEED)
    s.tier = 'restaurant'
    s.unlocked = Object.keys(DEFS.dishes)
    return s
  }

  it('drinks have their own cap of 2; dishes keep the cap of 6', () => {
    expect(DRINK_MENU_CAP).toBe(2)
    expect(MENU_CAP.restaurant).toBe(6)
    const s = restaurant()
    const six = DISH_IDS.slice(0, 6)
    expect(applyCommand(s, DEFS, { type: 'setMenu', dishes: [...six, 'lemonade', 'smoothie'] }).result.ok).toBe(true)
    const three = applyCommand(s, DEFS, { type: 'setMenu', dishes: [...six, 'lemonade', 'smoothie', 'cola'] })
    expect(three.result).toMatchObject({ ok: false, reason: 'too many drinks' })
    const seven = applyCommand(s, DEFS, { type: 'setMenu', dishes: [...DISH_IDS, 'lemonade'] })
    expect(seven.result).toMatchObject({ ok: false, reason: 'menu full' })
  })

  it('sides have their own cap of 1, apart from the drinks and the dishes', () => {
    expect(SIDE_MENU_CAP).toBe(1)
    const s = restaurant()
    const six = DISH_IDS.slice(0, 6)
    expect(applyCommand(s, DEFS, { type: 'setMenu', dishes: [...six, 'lemonade', 'smoothie', 'bread'] }).result.ok).toBe(true)
    const two = applyCommand(s, DEFS, { type: 'setMenu', dishes: ['fries', 'bread', 'olives'] })
    expect(two.result).toMatchObject({ ok: false, reason: 'too many sides' })
  })

  it('desserts have their own cap of 1, apart from the drinks, the sides and the dishes', () => {
    expect(DESSERT_MENU_CAP).toBe(1)
    const s = restaurant()
    const six = DISH_IDS.slice(0, 6)
    expect(applyCommand(s, DEFS, { type: 'setMenu', dishes: [...six, 'lemonade', 'smoothie', 'bread', 'iceCream'] }).result.ok).toBe(true)
    const two = applyCommand(s, DEFS, { type: 'setMenu', dishes: ['fries', 'iceCream', 'sundae'] })
    expect(two.result).toMatchObject({ ok: false, reason: 'too many desserts' })
  })

  it('drinks do not use up dish slots', () => {
    const s = restaurant()
    const out = applyCommand(s, DEFS, { type: 'setMenu', dishes: ['lemonade', 'smoothie', ...DISH_IDS.slice(0, 6)] })
    expect(out.result.ok).toBe(true)
  })
})
