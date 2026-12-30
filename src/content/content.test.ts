// Content sanity tests (plan Step 2): every recipe input exists, every dish can be made
// from pantry ingredients through station recipes and assembler recipes, and every cost
// is a positive integer in cents. Also a smoke test that the sim runs on the real DEFS.

import { describe, expect, it } from 'vitest'
import { applyCommand } from '../sim/commands.ts'
import { BRANCH_MAX, BRANCH_OPEN_FEES, CHAIN_GOAL_BRANCHES, RULE_SLOTS } from '../sim/constants.ts'
import { createGame } from '../sim/game.ts'
import { blueprintOf } from '../sim/blueprint.ts'
import { starterKitProblem } from '../sim/franchise.ts'
import { isSpoiled } from '../sim/spoil.ts'
import { ingredientCostOf } from './dishes.ts'
import { DEFS } from './index.ts'

function debug(message: string): void {
  console.log(`[DEBUG content] ${message}\n`)
}

const isCents = (n: unknown): boolean => typeof n === 'number' && Number.isInteger(n) && n > 0

describe('content', () => {
  it('every recipe input and output is a known item', () => {
    for (const r of DEFS.stationRecipes) {
      expect(DEFS.items[r.input], `${r.station} input ${r.input}`).toBeDefined()
      expect(DEFS.items[r.output], `${r.station} output ${r.output}`).toBeDefined()
      expect(Number.isInteger(r.ticks) && r.ticks > 0).toBe(true)
    }
    for (const d of Object.values(DEFS.dishes)) {
      expect(DEFS.items[d.id]?.kind, `dish item ${d.id}`).toBe('dish')
      for (const input of d.inputs ?? []) expect(DEFS.items[input], `${d.id} input ${input}`).toBeDefined()
      expect((d.inputs ?? []).length).toBeLessThanOrEqual(3)
    }
  })

  it('every dish is reachable from pantry ingredients', () => {
    const made = new Set(Object.values(DEFS.items).filter((i) => i.kind === 'raw').map((i) => i.id))
    for (let changed = true; changed; ) {
      changed = false
      const add = (id: string): void => {
        if (!made.has(id)) {
          made.add(id)
          changed = true
        }
      }
      for (const r of DEFS.stationRecipes) if (made.has(r.input)) add(r.output)
      for (const d of Object.values(DEFS.dishes)) {
        if (d.inputs !== undefined && d.inputs.every((i) => made.has(i))) add(d.id)
      }
    }
    debug(`producible items: ${[...made].join(',')}`)
    for (const d of Object.values(DEFS.dishes)) expect(made.has(d.id), `${d.id} reachable`).toBe(true)
    for (const i of Object.values(DEFS.items)) expect(made.has(i.id), `${i.id} reachable`).toBe(true)
  })

  it('costs and prices are positive integers', () => {
    for (const i of Object.values(DEFS.items)) if (i.kind === 'raw') expect(isCents(i.cost), `${i.id} cost`).toBe(true)
    for (const b of Object.values(DEFS.buildings)) {
      if (b.placeable) expect(isCents(b.cost), `${b.kind} cost`).toBe(true)
      if (b.fast !== undefined) expect(isCents(b.fast.cost)).toBe(true)
      if (b.pro !== undefined) expect(isCents(b.pro.cost), `${b.kind} pro cost`).toBe(true)
    }
    for (const d of Object.values(DEFS.dishes)) {
      expect(isCents(d.refPrice), `${d.id} price`).toBe(true)
      if (!d.startsUnlocked) expect(isCents(d.unlockCost), `${d.id} unlock`).toBe(true)
    }
  })

  it('has the plan costs and starting dishes', () => {
    expect(DEFS.buildings.chopper.cost).toBe(2500)
    expect(DEFS.buildings.assembler.tiles).toBe(2)
    expect(DEFS.buildings.belt.fast).toEqual({ cost: 300, requiresTier: 'restaurant' })
    // Pro stations (GAME_DESIGN 5.3): restaurant tier, about twice the base price; no pro chopper, belt or pantry.
    expect(DEFS.buildings.fryer.pro).toEqual({ cost: 8000, requiresTier: 'restaurant' })
    expect(DEFS.buildings.stove.pro).toEqual({ cost: 12000, requiresTier: 'restaurant' })
    expect(DEFS.buildings.assembler.pro).toEqual({ cost: 10000, requiresTier: 'restaurant' })
    for (const b of Object.values(DEFS.buildings)) {
      if (!['fryer', 'stove', 'oven', 'assembler'].includes(b.kind)) expect(b.pro, `${b.kind} has no pro`).toBeUndefined()
    }
    expect(Object.values(DEFS.dishes).filter((d) => d.startsUnlocked).map((d) => d.id)).toEqual(['fries', 'salad'])
    expect(Object.keys(DEFS.dishes)).toHaveLength(22)
  })

  it('the sim places and refunds with the real defs', () => {
    const s0 = createGame(DEFS, 'content')
    const placed = applyCommand(s0, DEFS, { type: 'place', kind: 'fryer', x: 3, y: 2, dir: 1 })
    expect(placed.state.money).toBe(15000 - 4000)
    const removed = applyCommand(placed.state, DEFS, { type: 'remove', x: 3, y: 2 })
    expect(removed.state.money).toBe(15000)
  })
})

describe('ingredientCostOf', () => {
  it('follows the recipe chain down to pantry prices', () => {
    const cost = (dish: string): number => ingredientCostOf(dish)
    expect(cost('fries')).toBe(30) // potato
    expect(cost('soup')).toBe(40) // tomato
    expect(cost('salad')).toBe(80) // lettuce + tomato
    expect(cost('sandwich')).toBe(120) // bread + tomato + lettuce
    expect(cost('burger')).toBe(210) // bun + patty + tomato
    expect(cost('riceBowl')).toBe(150) // rice + patty
    expect(cost('fishAndChips')).toBe(180) // fish + potato (the fries)
    expect(cost('cheeseburger')).toBe(230) // bun + patty + cheese
    expect(cost('springRoll')).toBe(70) // rice + lettuce
    expect(cost('fishTaco')).toBe(230) // fish + lettuce + tomato
    expect(cost('pumpkinSoup')).toBe(40) // pumpkin
    expect(cost('beefStew')).toBe(150) // patty + potato
    expect(cost('lemonade')).toBe(40) // lemon
    expect(cost('smoothie')).toBe(60) // fruit (chopped)
    expect(cost('pizza')).toBe(130) // dough (rolled, baked) + tomato (sliced) + cheese
    expect(cost('garlicBread')).toBe(30) // dough
  })

  it('uses a price override for raw items only', () => {
    expect(ingredientCostOf('salad', (id) => (id === 'tomato' ? 100 : undefined))).toBe(140)
    expect(ingredientCostOf('salad', () => undefined)).toBe(80)
  })

  it('matches the raw item costs in DEFS, never exceeds the reference price, and is 0 for unknown ids', () => {
    for (const d of Object.values(DEFS.dishes)) {
      expect(ingredientCostOf(d.id), d.id).toBeGreaterThan(0)
      expect(ingredientCostOf(d.id), d.id).toBeLessThan(d.refPrice)
    }
    expect(ingredientCostOf('nope')).toBe(0)
    expect(ingredientCostOf('potato')).toBe(DEFS.items['potato'].cost)
  })
})

describe('seasons', () => {
  const seasons = DEFS.seasons ?? []

  it('has four seasons, each with exactly one seasonal restaurant dish', () => {
    expect(seasons.map((x) => x.id)).toEqual(['spring', 'summer', 'autumn', 'winter'])
    for (const season of seasons) {
      const dishes = Object.values(DEFS.dishes).filter((d) => d.season === season.id)
      expect(dishes, season.id).toHaveLength(1)
      expect(dishes[0].requiresTier, season.id).toBe('restaurant')
    }
  })

  it('every dish.season names a season and every percent key is a known raw item or dish', () => {
    const ids = new Set(seasons.map((x) => x.id))
    for (const d of Object.values(DEFS.dishes)) if (d.season !== undefined) expect(ids.has(d.season), d.id).toBe(true)
    for (const season of seasons) {
      for (const [item, pct] of Object.entries(season.costPercent)) {
        expect(DEFS.items[item]?.kind, `${season.id} ${item}`).toBe('raw')
        expect(pct).toBeGreaterThan(0)
      }
      for (const [dish, pct] of Object.entries(season.tastePercent)) {
        expect(DEFS.dishes[dish], `${season.id} ${dish}`).toBeDefined()
        expect(pct).toBeGreaterThan(0)
      }
      expect(season.branchPercent).toBeGreaterThan(0)
    }
  })

  it('pizza sells a little worse in summer and better in winter; garlic bread has no season taste', () => {
    const taste = (dish: string): (number | undefined)[] => seasons.map((x) => x.tastePercent[dish])
    expect(taste('pizza')).toEqual([undefined, 90, undefined, 125])
    expect(taste('garlicBread')).toEqual([undefined, undefined, undefined, undefined])
  })

  it('pumpkin is a raw item that does not spoil', () => {
    expect(DEFS.items['pumpkin']).toMatchObject({ kind: 'raw', cost: 40 })
    expect(DEFS.items['pumpkin'].spoilTicks).toBeUndefined()
  })
})

describe('drinks pack', () => {
  it('the blender is restaurant tier only, listed after the pass, with no pro variant', () => {
    const kinds = Object.keys(DEFS.buildings)
    expect(DEFS.buildings.blender).toMatchObject({ cost: 5000, requiresTier: 'restaurant', tiles: 1, placeable: true })
    expect(DEFS.buildings.blender.pro).toBeUndefined()
    expect(kinds.indexOf('blender')).toBeGreaterThan(kinds.indexOf('pass'))
  })

  it('lemonade and smoothie are restaurant add-ons made by the blender', () => {
    for (const id of ['lemonade', 'smoothie']) {
      const d = DEFS.dishes[id]
      expect(d.addOn, id).toBe(true)
      expect(d.requiresTier, id).toBe('restaurant')
      expect(d.startsUnlocked, id).toBe(false)
      expect(d.inputs, id).toBeUndefined()
      expect(DEFS.stationRecipes.some((r) => r.station === 'blender' && r.output === id), id).toBe(true)
    }
    expect(DEFS.dishes.lemonade).toMatchObject({ refPrice: 150, unlockCost: 6000 })
    expect(DEFS.dishes.smoothie).toMatchObject({ refPrice: 250, unlockCost: 9000 })
    expect(Object.values(DEFS.dishes).filter((d) => d.addOn === true && d.side !== true && d.dessert !== true).map((d) => d.id)).toEqual(['lemonade', 'smoothie'])
  })

  it('choppedFruit comes from a chopper recipe on fruit', () => {
    expect(DEFS.stationRecipes).toContainEqual({ station: 'chopper', input: 'fruit', output: 'choppedFruit', ticks: 20 })
    expect(DEFS.items.lemon).toMatchObject({ kind: 'raw', cost: 40 })
    expect(DEFS.items.fruit).toMatchObject({ kind: 'raw', cost: 60 })
  })

  it('a stall kit holding a blender does not fit a fresh stall', () => {
    const base = createGame(DEFS, 'kit')
    const placed = applyCommand({ ...base, tier: 'restaurant' }, DEFS, { type: 'place', kind: 'blender', x: 2, y: 3, dir: 1 })
    expect(placed.result.ok).toBe(true)
    const kit = blueprintOf(placed.state, DEFS)
    expect(starterKitProblem(DEFS, kit, { width: kit.width, height: kit.height })).toBe('not a stall building')
  })
})

describe('oven pack', () => {
  it('the oven is restaurant tier only, listed after the blender, with a pro variant at twice the price', () => {
    const kinds = Object.keys(DEFS.buildings)
    expect(DEFS.buildings.oven).toMatchObject({ cost: 7000, requiresTier: 'restaurant', tiles: 1, placeable: true })
    expect(DEFS.buildings.oven.pro).toEqual({ cost: 14000, requiresTier: 'restaurant' })
    expect(kinds.indexOf('oven')).toBe(kinds.indexOf('blender') + 1)
  })

  it('bakes rolled dough into crust and dough into garlic bread; the chopper rolls the dough', () => {
    expect(DEFS.stationRecipes).toContainEqual({ station: 'chopper', input: 'dough', output: 'rolledDough', ticks: 20 })
    expect(DEFS.stationRecipes).toContainEqual({ station: 'oven', input: 'rolledDough', output: 'crust', ticks: 60 })
    expect(DEFS.stationRecipes).toContainEqual({ station: 'oven', input: 'dough', output: 'garlicBread', ticks: 60 })
    expect(DEFS.items.dough).toMatchObject({ kind: 'raw', cost: 30 })
    expect(DEFS.items.dough.spoilTicks).toBeUndefined()
  })

  it('pizza is a dish and garlic bread a side add-on, both restaurant tier with no season', () => {
    expect(DEFS.dishes.pizza).toMatchObject({ refPrice: 1400, popularity: 3, unlockCost: 15000, inputs: ['crust', 'slicedTomato', 'cheese'] })
    expect(DEFS.dishes.garlicBread).toMatchObject({ refPrice: 150, popularity: 2, unlockCost: 8000, addOn: true, side: true })
    expect(DEFS.dishes.pizza.addOn).toBeUndefined()
    for (const id of ['pizza', 'garlicBread']) {
      const d = DEFS.dishes[id]
      expect(d.requiresTier, id).toBe('restaurant')
      expect(d.startsUnlocked, id).toBe(false)
      expect(d.season, id).toBeUndefined()
    }
    expect(DEFS.dishes.garlicBread.inputs).toBeUndefined()
  })

  it('a stall kit holding an oven does not fit a fresh stall', () => {
    const base = createGame(DEFS, 'kit')
    const placed = applyCommand({ ...base, tier: 'restaurant' }, DEFS, { type: 'place', kind: 'oven', x: 2, y: 3, dir: 1 })
    expect(placed.result.ok).toBe(true)
    const kit = blueprintOf(placed.state, DEFS)
    expect(starterKitProblem(DEFS, kit, { width: kit.width, height: kit.height })).toBe('not a stall building')
  })
})

describe('prestige tiers', () => {
  const tiers = DEFS.prestige ?? []

  it('are numbered 1..n in order with positive costs and percents of at least 100', () => {
    expect(tiers.length).toBeGreaterThan(0)
    tiers.forEach((t, i) => {
      expect(t.tier).toBe(i + 1)
      expect(t.cost).toBeGreaterThan(0)
      expect(t.rentPercent).toBeGreaterThanOrEqual(100)
      expect(t.pointsPercent).toBeGreaterThanOrEqual(100)
    })
  })

  it('never lower the rule slots or the branch limit, and a fee exists for every branch', () => {
    let slots: number = RULE_SLOTS
    let branches: number = BRANCH_MAX
    for (const t of tiers) {
      expect(t.ruleSlots).toBeGreaterThanOrEqual(slots)
      expect(t.branchMax).toBeGreaterThanOrEqual(branches)
      slots = t.ruleSlots
      branches = t.branchMax
    }
    expect(BRANCH_OPEN_FEES.length).toBeGreaterThanOrEqual(branches)
    expect(CHAIN_GOAL_BRANCHES).toBeLessThanOrEqual(BRANCH_MAX)
  })
})

describe('pasta line', () => {
  it('the boiler is restaurant tier only with no pro variant, listed after the freezer', () => {
    const kinds = Object.keys(DEFS.buildings)
    expect(DEFS.buildings.boiler).toMatchObject({ cost: 6500, requiresTier: 'restaurant', tiles: 1, placeable: true })
    expect(DEFS.buildings.boiler.pro).toBeUndefined()
    expect(kinds.indexOf('boiler')).toBe(kinds.indexOf('freezer') + 1)
  })

  it('rolled dough boils into fresh pasta, which does not spoil', () => {
    expect(DEFS.stationRecipes).toContainEqual({ station: 'boiler', input: 'rolledDough', output: 'pasta', ticks: 60 })
    expect(DEFS.items.pasta).toMatchObject({ kind: 'processed' })
    expect(DEFS.items.pasta.spoilTicks).toBeUndefined()
  })

  it('spaghetti and mac and cheese are normal restaurant dishes with no season', () => {
    expect(DEFS.dishes.spaghetti).toMatchObject({ refPrice: 900, popularity: 2, unlockCost: 12000, inputs: ['pasta', 'slicedTomato'] })
    expect(DEFS.dishes.macAndCheese).toMatchObject({ refPrice: 1100, popularity: 2, unlockCost: 15000, inputs: ['pasta', 'cheese'] })
    for (const id of ['spaghetti', 'macAndCheese']) {
      const d = DEFS.dishes[id]
      expect(d.requiresTier, id).toBe('restaurant')
      expect(d.startsUnlocked, id).toBe(false)
      expect(d.addOn, id).toBeUndefined()
      expect(d.season, id).toBeUndefined()
      expect(DEFS.items[id].spoilTicks, id).toBe(600)
      for (const season of DEFS.seasons ?? []) expect(season.tastePercent[id]).toBeUndefined()
    }
    expect(ingredientCostOf('spaghetti')).toBe(70)
    expect(ingredientCostOf('macAndCheese')).toBe(90)
  })

  it('a stall kit holding a boiler does not fit a fresh stall', () => {
    const base = createGame(DEFS, 'kit')
    const placed = applyCommand({ ...base, tier: 'restaurant' }, DEFS, { type: 'place', kind: 'boiler', x: 2, y: 3, dir: 1 })
    expect(placed.result.ok).toBe(true)
    const kit = blueprintOf(placed.state, DEFS)
    expect(starterKitProblem(DEFS, kit, { width: kit.width, height: kit.height })).toBe('not a stall building')
  })
})

describe('sushi line', () => {
  it('cucumber is fresh produce; sliced cucumber and sliced fish spoil like other sliced produce', () => {
    expect(DEFS.items.cucumber).toMatchObject({ kind: 'raw', cost: 40, spoilTicks: 600 })
    for (const id of ['slicedCucumber', 'slicedFish']) expect(DEFS.items[id], id).toMatchObject({ kind: 'processed', spoilTicks: 600 })
  })

  it('the chopper slices cucumber and fish; fish still fries', () => {
    expect(DEFS.stationRecipes).toContainEqual({ station: 'chopper', input: 'cucumber', output: 'slicedCucumber', ticks: 20 })
    expect(DEFS.stationRecipes).toContainEqual({ station: 'chopper', input: 'fish', output: 'slicedFish', ticks: 20 })
    expect(DEFS.stationRecipes).toContainEqual({ station: 'fryer', input: 'fish', output: 'friedFish', ticks: 60 })
  })

  it('fish sushi and cucumber roll are normal restaurant dishes with no season that go off in 300 ticks', () => {
    expect(DEFS.dishes.fishSushi).toMatchObject({ refPrice: 1200, popularity: 2, unlockCost: 15000, inputs: ['cookedRice', 'slicedFish'] })
    expect(DEFS.dishes.cucumberRoll).toMatchObject({ refPrice: 650, popularity: 2, unlockCost: 10000, inputs: ['cookedRice', 'slicedCucumber'] })
    for (const id of ['fishSushi', 'cucumberRoll']) {
      const d = DEFS.dishes[id]
      expect(d.requiresTier, id).toBe('restaurant')
      expect(d.startsUnlocked, id).toBe(false)
      expect(d.addOn, id).toBeUndefined()
      expect(d.season, id).toBeUndefined()
      expect(isSpoiled(DEFS, { id: 1, type: id, bornTick: 0 }, 299), id).toBe(false)
      expect(isSpoiled(DEFS, { id: 1, type: id, bornTick: 0 }, 300), id).toBe(true)
      for (const season of DEFS.seasons ?? []) expect(season.tastePercent[id]).toBeUndefined()
    }
    expect(ingredientCostOf('fishSushi')).toBe(180)
    expect(ingredientCostOf('cucumberRoll')).toBe(70)
  })
})

describe('dessert pack', () => {
  it('the freezer is restaurant tier only with no pro variant, listed after the oven', () => {
    const kinds = Object.keys(DEFS.buildings)
    expect(DEFS.buildings.freezer).toMatchObject({ cost: 6000, requiresTier: 'restaurant', tiles: 1, placeable: true })
    expect(DEFS.buildings.freezer.pro).toBeUndefined()
    expect(kinds.indexOf('freezer')).toBe(kinds.indexOf('oven') + 1)
  })

  it('milk freezes into ice cream in 60 ticks; the sundae is assembled from ice cream and chopped fruit', () => {
    expect(DEFS.stationRecipes).toContainEqual({ station: 'freezer', input: 'milk', output: 'iceCream', ticks: 60 })
    expect(DEFS.items.milk).toMatchObject({ kind: 'raw', cost: 40, spoilTicks: 600 })
    expect(DEFS.dishes.sundae.inputs).toEqual(['iceCream', 'choppedFruit'])
    expect(DEFS.dishes.iceCream.inputs).toBeUndefined()
  })

  it('ice cream and sundae are restaurant dessert add-ons with the planned prices', () => {
    expect(DEFS.dishes.iceCream).toMatchObject({ refPrice: 200, unlockCost: 6000, addOn: true, dessert: true, requiresTier: 'restaurant', startsUnlocked: false })
    expect(DEFS.dishes.sundae).toMatchObject({ refPrice: 350, unlockCost: 9000, addOn: true, dessert: true, requiresTier: 'restaurant', startsUnlocked: false })
    expect(DEFS.dishes.iceCream.side).toBeUndefined()
    expect(Object.values(DEFS.dishes).filter((d) => d.dessert === true).map((d) => d.id)).toEqual(['iceCream', 'sundae'])
  })

  it('desserts melt in 300 ticks, half a dish; milk lasts as long as other fresh produce', () => {
    expect(DEFS.items.iceCream.spoilTicks).toBe(300)
    expect(DEFS.items.sundae.spoilTicks).toBe(300)
    expect(DEFS.items.pizza.spoilTicks).toBe(600)
    for (const id of ['iceCream', 'sundae']) {
      expect(isSpoiled(DEFS, { id: 1, type: id, bornTick: 0 }, 299)).toBe(false)
      expect(isSpoiled(DEFS, { id: 1, type: id, bornTick: 0 }, 300)).toBe(true)
    }
    expect(isSpoiled(DEFS, { id: 2, type: 'garlicBread', bornTick: 0 }, 300)).toBe(false)
  })

  it('ingredient cost: ice cream 40 (milk), sundae 100 (milk and fruit)', () => {
    expect(ingredientCostOf('iceCream')).toBe(40)
    expect(ingredientCostOf('sundae')).toBe(100)
  })

  it('a stall kit holding a freezer does not fit a fresh stall', () => {
    const base = createGame(DEFS, 'kit')
    const placed = applyCommand({ ...base, tier: 'restaurant' }, DEFS, { type: 'place', kind: 'freezer', x: 2, y: 3, dir: 1 })
    expect(placed.result.ok).toBe(true)
    const kit = blueprintOf(placed.state, DEFS)
    expect(starterKitProblem(DEFS, kit, { width: kit.width, height: kit.height })).toBe('not a stall building')
  })
})
