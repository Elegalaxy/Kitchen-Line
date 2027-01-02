// Tests for the scripted journey player (harness only): it drives the sim only through
// applyCommand, is deterministic, and one seed gets from the empty start to the end screen.
// Kept small: two full journeys (about 18 days each) plus short runs.

import { describe, expect, it } from 'vitest'
import { DEFS } from '../content/index.ts'
import { formatJourneyTable, stat } from './journey.ts'
import { applyCommand } from '../sim/commands.ts'
import { DAY_TICKS } from '../sim/constants.ts'
import { PAUSE_LEAD_TICKS, resumeAfterDay, runServiceDay } from './pausePolicy.ts'
import { footprint } from '../sim/grid.ts'
import { projectList, runJourney } from './player.ts'
import { buildLayoutState } from './run.ts'

describe('pantry pause policy', () => {
  it('pauses the pantries near closing, resumes them next day, and changes the run', () => {
    const on = runJourney(DEFS, 'journey-1', { maxDays: 3 })
    const off = runJourney(DEFS, 'journey-1', { maxDays: 3, pausePantries: false })
    expect(on.failures).toEqual([])
    expect(on.hash).not.toBe(off.hash)
    // Resumed in the build phase after dismissing the summary: no pantry is left paused.
    expect(Object.values(on.state.buildings).some((b) => b.kind === 'pantry' && b.paused === true)).toBe(false)
  })

  it('runServiceDay pauses for the last PAUSE_LEAD_TICKS ticks only', () => {
    const start = buildLayoutState(DEFS, 'friesLine', 'demo')
    const open = applyCommand(start, DEFS, { type: 'openService' })
    if (!open.result.ok) throw new Error('open rejected')
    const end = runServiceDay(open.state, DEFS, true)
    const pantries = Object.values(end.buildings).filter((b) => b.kind === 'pantry')
    expect(pantries.length).toBeGreaterThan(0)
    expect(pantries.every((b) => b.paused === true)).toBe(true)
    expect(Object.values(resumeAfterDay(end, DEFS).buildings).some((b) => b.kind === 'pantry' && b.paused === true)).toBe(false)
    expect(PAUSE_LEAD_TICKS).toBeLessThan(DAY_TICKS)
  })
})

describe('starve window (critic stress test)', () => {
  const opened = () => {
    const open = applyCommand(buildLayoutState(DEFS, 'friesLine', 'demo'), DEFS, { type: 'openService' })
    if (!open.result.ok) throw new Error('open rejected')
    return open.state
  }
  const paused = (s: ReturnType<typeof opened>) => Object.values(s.buildings).filter((b) => b.kind === 'pantry').every((b) => b.paused === true)

  it('resumes the pantries after the window and still pauses them near closing', () => {
    const noClosePause = runServiceDay(opened(), DEFS, false, undefined, { from: 300, to: 800 })
    expect(paused(noClosePause)).toBe(false)
    expect(noClosePause.phase).toBe('summary')
    const withClosePause = runServiceDay(opened(), DEFS, true, undefined, { from: 300, to: 800 })
    expect(paused(withClosePause)).toBe(true)
    // A window that runs past the closing pause just stays paused.
    expect(paused(runServiceDay(opened(), DEFS, true, undefined, { from: 300, to: DAY_TICKS }))).toBe(true)
  })

  it('serves fewer dishes while the line is starved', () => {
    const plain = runServiceDay(opened(), DEFS, true)
    const starved = runServiceDay(opened(), DEFS, true, undefined, { from: 200, to: 1800 })
    expect(starved.lastDay?.served ?? 0).toBeLessThan(plain.lastDay?.served ?? 0)
  })
})

describe('runJourney', () => {
  it('reaches the first goals in a few days without a rejected command', () => {
    const r = runJourney(DEFS, 'journey-1', { maxDays: 4 })
    expect(r.days).toHaveLength(4)
    expect(r.goalDay['first-dish']).toBe(1)
    expect(r.failures).toEqual([])
    expect(r.days[0].bought).toContain('fries')
    expect(r.days[3].menuSize).toBeGreaterThanOrEqual(2)
  })

  it('starts from a built layout for free and skips the lines it covers', () => {
    const plain = runJourney(DEFS, 'journey-1', { maxDays: 3 })
    const start = runJourney(DEFS, 'journey-1', { maxDays: 3, startLayout: 'friesSaladLine' })
    expect(start.failures).toEqual([])
    expect(start.days[0].bought).not.toContain('fries')
    expect(start.days[0].bought).not.toContain('salad')
    expect(start.days[0].menuSize).toBe(2)
    expect(start.hash).not.toBe(plain.hash)
    expect(() => runJourney(DEFS, 'journey-1', { maxDays: 1, startLayout: 'nope' })).toThrow('unknown start layout')
    expect(() => runJourney(DEFS, 'journey-1', { maxDays: 1, startLayout: 'fishAndChipsLine' })).toThrow('sets the tier')
  })

  it('is deterministic: same seed, same hash', () => {
    const a = runJourney(DEFS, 'journey-2', { maxDays: 3 })
    const b = runJourney(DEFS, 'journey-2', { maxDays: 3 })
    expect(a.hash).toBe(b.hash)
    expect(runJourney(DEFS, 'journey-3', { maxDays: 3 }).hash).not.toBe(a.hash)
  })

  it('one seed goes from the stall to the end screen with all goals done', () => {
    const r = runJourney(DEFS, 'journey-1', { maxDays: 30 })
    expect(r.failures).toEqual([])
    expect(r.upgradeDay).not.toBeNull()
    expect(r.wonDay).not.toBeNull()
    expect(r.wonDay as number).toBeGreaterThan(r.upgradeDay as number)
    expect(r.state.phase).toBe('won')
    expect(r.state.tier).toBe('restaurant')
    expect(r.state.menu.length).toBeGreaterThanOrEqual(5)
    for (const id of ['first-dish', 'serve-100', 'rating-4', 'profit-300', 'menu-5', 'great-day', 'restaurant-profit']) {
      expect(r.goalDay[id], id).not.toBeNull()
    }
    expect(r.goalDay['restaurant-profit'] as number).toBeGreaterThanOrEqual(r.goalDay['great-day'] as number)
  }, 120_000)

  it('buys the second pass, the second fryer line into it and all four restaurant upgrades', () => {
    const r = runJourney(DEFS, 'journey-1', { maxDays: 30, secondFryer: 'always' })
    const passes = Object.values(r.state.buildings).filter((b) => b.kind === 'pass')
    expect(passes.map((p) => [p.x, p.y])).toEqual([[7, 2], [9, 2]])
    const feed = r.state.buildings[r.state.tiles[3 * r.state.width + 9] as number]
    expect(feed).toMatchObject({ kind: 'belt', dir: 0 }) // (9,3) faces north into the second pass
    expect(r.state.upgrades).toEqual(['tables', 'sign', 'music', 'plates'])
    expect(r.restaurantSpent).toBeGreaterThan(0)
    expect(r.days.some((d) => d.bought.includes('pass2'))).toBe(true)
    expect(r.failures).toEqual([])
  }, 120_000)

  it('--no-pass2 and --no-upgrades keep the old east join and buy no upgrade', () => {
    const r = runJourney(DEFS, 'journey-1', { maxDays: 30, secondFryer: 'always', pass2: false, upgrades: false })
    expect(Object.values(r.state.buildings).filter((b) => b.kind === 'pass')).toHaveLength(1)
    const feed = r.state.buildings[r.state.tiles[3 * r.state.width + 9] as number]
    expect(feed).toMatchObject({ kind: 'belt', dir: 3 })
    expect('upgrades' in r.state).toBe(false)
    expect(r.wonDay).not.toBeNull()
    expect(r.failures).toEqual([])
  }, 120_000)
})

describe('pro fryer', () => {
  it('swaps the fries fryer for a pro fryer after fries customers gave up, and --no-pro never does', () => {
    const r = runJourney(DEFS, 'journey-1', { maxDays: 30 })
    expect(r.proFryerDay).not.toBeNull()
    expect(r.days.filter((d) => d.bought.includes('pro:fryer'))).toHaveLength(1)
    const fryer = r.state.buildings[r.state.tiles[2 * r.state.width + 4] as number]
    expect(fryer).toMatchObject({ kind: 'fryer', pro: true })
    expect(r.failures).toEqual([])
    const off = runJourney(DEFS, 'journey-1', { maxDays: 30, pro: false })
    expect(off.proFryerDay).toBeNull()
    expect(Object.values(off.state.buildings).some((b) => b.kind === 'fryer' && b.pro === true)).toBe(false)
  }, 120_000)
})

describe('chain stage', () => {
  it('after the restaurant end screen the player opens branches and stops at the chain end screen; without chain it stops at won', () => {
    const r = runJourney(DEFS, 'journey-1', { maxDays: 60, chain: true })
    expect(r.failures).toEqual([])
    expect(r.wonDay).not.toBeNull()
    expect(r.branchDay[0]).not.toBeNull()
    expect(r.branchDay[0] as number).toBeGreaterThan(r.wonDay as number)
    expect(r.state.branches?.length).toBeGreaterThan(0)
    expect(r.days.some((d) => d.branchNets.length > 0)).toBe(true)
    expect(r.branchSpent).toBeGreaterThan(0)
    const off = runJourney(DEFS, 'journey-1', { maxDays: 60 })
    expect(off.chain).toBe(false)
    expect(off.state.branches).toBeUndefined()
    expect(off.days.length).toBe(off.wonDay)
    if (r.chainDay !== null) expect(r.state.chainWon).toBe(true)
  }, 120_000)
})

describe('journey table', () => {
  it('adds the pumpkin soup line in autumn only, pauses its pantry otherwise, and --no-seasonal never builds it', () => {
    const r = runJourney(DEFS, 'journey-1', { chain: true, maxDays: 30 })
    expect(r.failures).toEqual([])
    expect(r.days.some((d) => d.bought.includes('pumpkinSoup'))).toBe(true)
    const listed = r.days.filter((d) => d.pumpkinServed !== null)
    expect(listed.length).toBeGreaterThan(0)
    expect(listed.every((d) => d.season === 'autumn')).toBe(true)
    expect(listed.some((d) => (d.pumpkinServed ?? 0) > 0)).toBe(true)
    // After the first autumn the pantry exists but stays paused until the next one.
    const built = r.days.filter((d) => d.pumpkinPantryOn !== null)
    expect(built.some((d) => d.season !== 'autumn')).toBe(true)
    expect(built.every((d) => d.pumpkinPantryOn === (d.season === 'autumn'))).toBe(true)
    const off = runJourney(DEFS, 'journey-1', { chain: true, maxDays: 30, seasonal: false })
    expect(off.days.some((d) => d.bought.includes('pumpkinSoup'))).toBe(false)
  }, 120_000)

  it('speeds up a slowed line on its trend day, so it sells more than with --no-trend', () => {
    const best = (trendSupply: boolean): number =>
      Math.max(
        0,
        ...['journey-1', 'journey-2', 'journey-3'].flatMap((seed) =>
          runJourney(DEFS, seed, { chain: true, maxDays: 24, trendSupply }).days.flatMap((d) =>
            d.trend === 'riceBowl' || d.trend === 'sandwich' ? [d.trendServed] : [],
          ),
        ),
      )
    expect(best(true)).toBeGreaterThan(best(false))
  }, 120_000)

  it('stat takes the lower median and ignores nulls', () => {
    expect(stat([3, null, 1, 2, 10])).toEqual({ median: 2, min: 1, max: 10, n: 4 })
    expect(stat([null])).toBeNull()
  })

  it('formats one row per seed and the aggregate rows', () => {
    const lines = formatJourneyTable([runJourney(DEFS, 'journey-1', { maxDays: 2 })])
    expect(lines[0]).toMatch(/^seed\s+dish1/)
    expect(lines[1]).toMatch(/^journey-1\s+1\s/)
    expect(lines.some((l) => l.startsWith('median'))).toBe(true)
    expect(lines[0]).toContain('goal7')
    expect(lines.some((l) => l.startsWith('reached the end screen: 0/1'))).toBe(true)
  })
})

describe('lemonade project (drinks pack)', () => {
  it('uses tiles no other project uses, inside the 12x9 restaurant grid, and ends in the second pass', () => {
    const projects = projectList()
    const lemonade = projects.find((p) => p.id === 'lemonade')
    expect(lemonade).toBeDefined()
    const tilesOf = (cmds: (typeof projects)[number]['cmds']): string[] =>
      cmds.flatMap((c) => (c.type === 'place' ? footprint(c.kind, c.x, c.y, c.dir).map((t) => `${t.x},${t.y}`) : []))
    const mine = new Set(tilesOf(lemonade?.cmds ?? []))
    expect(mine.size).toBe(3)
    for (const p of projects) {
      if (p.id === 'lemonade') continue
      for (const t of tilesOf(p.cmds)) expect(mine.has(t), `${p.id} also uses ${t}`).toBe(false)
    }
    for (const t of mine) {
      const [x, y] = t.split(',').map(Number)
      expect(x).toBeLessThan(12)
      expect(y).toBeLessThan(9)
    }
    // The blender faces south into the second pass at (9,2).
    const blender = lemonade?.cmds.find((c) => c.type === 'place' && c.kind === 'blender')
    expect(blender).toMatchObject({ x: 9, y: 1, dir: 2 })
    const pass2 = projects.find((p) => p.id === 'pass2')?.cmds[0]
    expect(pass2).toMatchObject({ type: 'place', kind: 'pass', x: 9, y: 2 })
  })

  it('is off unless asked for: the default run never builds a blender', () => {
    const r = runJourney(DEFS, 'journey-1', { maxDays: 4 })
    expect(Object.values(r.state.buildings).some((b) => b.kind === 'blender')).toBe(false)
    expect(r.days.every((d) => d.addOnsSold === 0)).toBe(true)
  })
})

describe('catering (GAME_DESIGN 6.5)', () => {
  it('accepts and fills orders only with the option; without it the run is the same as before', () => {
    const on = runJourney(DEFS, 'journey-1', { maxDays: 14, catering: true })
    const off = runJourney(DEFS, 'journey-1', { maxDays: 14, catering: false })
    const plain = runJourney(DEFS, 'journey-1', { maxDays: 14 })
    expect(on.failures).toEqual([])
    expect(on.days.some((d) => d.cateringOffered)).toBe(true)
    const orders = on.days.flatMap((d) => (d.catering === null ? [] : [d.catering]))
    expect(orders.length).toBeGreaterThanOrEqual(1)
    expect(orders.some((o) => o.delivered > 0)).toBe(true)
    // An offered day always has a result at day end, and an accepted order is never left in the state.
    expect(on.days.every((d) => d.cateringOffered === (d.catering !== null))).toBe(true)
    expect(on.state.catering).toBeUndefined()
    expect(off.days.some((d) => d.cateringOffered || d.catering !== null)).toBe(false)
    expect(off.hash).toBe(plain.hash)
    expect(on.hash).not.toBe(off.hash)
  }, 60_000)

  it('declines offers for dishes whose line cannot fill an order (rice bowl, pumpkin soup)', () => {
    let declined = 0
    for (const seed of ['journey-4', 'journey-5', 'journey-7']) {
      const r = runJourney(DEFS, seed, { maxDays: 30, catering: true })
      expect(r.failures).toEqual([])
      for (const d of r.days) {
        if (d.catering !== null) {
          expect(['riceBowl', 'pumpkinSoup']).not.toContain(d.catering.dish)
          if (d.catering.second !== undefined) expect(['riceBowl', 'pumpkinSoup']).not.toContain(d.catering.second.dish)
        }
        if (d.cateringDeclined) {
          declined++
          expect(d.cateringOffered).toBe(false)
          expect(d.catering).toBeNull()
        }
      }
    }
    expect(declined).toBeGreaterThan(0)
  }, 120_000)
})

describe('pizza project (oven pack)', () => {
  const tilesOf = (cmds: ReturnType<typeof projectList>[number]['cmds']): string[] =>
    cmds.flatMap((c) => (c.type === 'place' ? footprint(c.kind, c.x, c.y, c.dir).map((t) => `${t.x},${t.y}`) : []))

  it('shares only the pass belt (9,3) with the second fryer line, uses no other project tile, and fits the 14x11 grid', () => {
    const projects = projectList()
    const pizza = projects.find((p) => p.id === 'pizza')
    expect(pizza).toBeDefined()
    const mine = tilesOf(pizza?.cmds ?? [])
    expect(new Set(mine).size).toBe(mine.length)
    const shared: string[] = []
    for (const p of projects) {
      if (['pizza', 'spaghetti', 'macAndCheese', 'fishSushi', 'cucumberRoll'].includes(p.id)) continue // pasta and sushi are never built with pizza
      for (const t of tilesOf(p.cmds)) if (mine.includes(t)) shared.push(`${p.id}:${t}`)
    }
    expect(shared).toEqual(['fries2:9,3'])
    for (const t of mine) {
      const [x, y] = t.split(',').map(Number)
      expect(x).toBeLessThan(14)
      expect(y).toBeLessThan(11)
    }
    expect(pizza).toMatchObject({ minWidth: 13, minHeight: 10, needs: ['pass2', 'sandwich'] })
  })

  it('is off unless asked for: the default run never builds an oven', () => {
    const r = runJourney(DEFS, 'journey-1', { maxDays: 4 })
    expect(Object.values(r.state.buildings).some((b) => b.kind === 'oven')).toBe(false)
    expect(r.days.every((d) => d.pizza === null)).toBe(true)
  })

  it('builds the line last, serves pizza from the oven, keeps it off the menu in autumn', () => {
    const r = runJourney(DEFS, 'journey-1', { maxDays: 30, pizza: true, chain: true })
    expect(r.failures).toEqual([])
    expect(Object.values(r.state.buildings).filter((b) => b.kind === 'oven').length).toBe(1)
    const first = r.days.findIndex((d) => d.bought.includes('pizza'))
    expect(first).toBeGreaterThan(0)
    // Everything else was bought first.
    const everythingElse = ['fries', 'salad', 'soup', 'riceBowl', 'sandwich', 'upgrade:plates', 'pass2']
    for (const id of everythingElse) expect(r.days.findIndex((d) => d.bought.includes(id)), id).toBeLessThanOrEqual(first)
    const onMenu = r.days.filter((d) => d.pizza !== null)
    expect(onMenu.length).toBeGreaterThan(0)
    expect(onMenu.some((d) => (d.pizza?.served ?? 0) > 0)).toBe(true)
    // In autumn the pumpkin soup keeps the 6th slot (when it is built), so pizza is not on the menu then.
    for (const d of r.days) if (d.season === 'autumn' && d.pumpkinServed !== null) expect(d.pizza, `day ${d.day}`).toBeNull()
  }, 60000)
})

describe('pasta projects (pasta line)', () => {
  const tilesOf = (cmds: ReturnType<typeof projectList>[number]['cmds']): string[] =>
    cmds.flatMap((c) => (c.type === 'place' ? footprint(c.kind, c.x, c.y, c.dir).map((t) => `${t.x},${t.y}`) : []))

  it('share only the pass belt (9,3) with the second fryer line (pizza aside) and fit the 14x11 grid', () => {
    const projects = projectList()
    const isPasta = (id: string): boolean => id === 'spaghetti' || id === 'macAndCheese'
    const mine = projects.filter((p) => isPasta(p.id)).flatMap((p) => tilesOf(p.cmds))
    expect(new Set(mine).size).toBe(mine.length)
    const shared: string[] = []
    for (const p of projects) {
      if (isPasta(p.id) || ['pizza', 'fishSushi', 'cucumberRoll'].includes(p.id)) continue
      for (const t of tilesOf(p.cmds)) if (mine.includes(t)) shared.push(`${p.id}:${t}`)
    }
    expect(shared).toEqual(['fries2:9,3'])
    for (const t of mine) {
      const [x, y] = t.split(',').map(Number)
      expect(x).toBeLessThan(14)
      expect(y).toBeLessThan(11)
    }
  })

  it('is off unless asked for: the default run never builds a boiler', () => {
    const r = runJourney(DEFS, 'journey-1', { maxDays: 4 })
    expect(Object.values(r.state.buildings).some((b) => b.kind === 'boiler')).toBe(false)
    expect(r.days.every((d) => d.pasta === null)).toBe(true)
  })

  it('builds both lines and sells both dishes', () => {
    const r = runJourney(DEFS, 'journey-1', { maxDays: 40, pasta: true, chain: true, drinks: true })
    expect(r.failures).toEqual([])
    expect(r.days.some((d) => d.bought.includes('spaghetti'))).toBe(true)
    expect(r.days.some((d) => d.bought.includes('macAndCheese'))).toBe(true)
    expect(r.days.some((d) => (d.pasta?.spaghetti ?? 0) > 0)).toBe(true)
    expect(r.days.some((d) => (d.pasta?.macAndCheese ?? 0) > 0)).toBe(true)
  }, 120_000)
})

describe('sushi projects (sushi line)', () => {
  const tilesOf = (cmds: ReturnType<typeof projectList>[number]['cmds']): string[] =>
    cmds.flatMap((c) => (c.type === 'place' ? footprint(c.kind, c.x, c.y, c.dir).map((t) => `${t.x},${t.y}`) : []))

  it('share only the pass belt (9,3) with the second fryer line (pizza and pasta aside) and fit the 14x11 grid', () => {
    const projects = projectList()
    const isSushi = (id: string): boolean => id === 'fishSushi' || id === 'cucumberRoll'
    const mine = projects.filter((p) => isSushi(p.id)).flatMap((p) => tilesOf(p.cmds))
    expect(new Set(mine).size).toBe(mine.length)
    const shared: string[] = []
    for (const p of projects) {
      if (isSushi(p.id) || ['pizza', 'spaghetti', 'macAndCheese'].includes(p.id)) continue
      for (const t of tilesOf(p.cmds)) if (mine.includes(t)) shared.push(`${p.id}:${t}`)
    }
    expect(shared).toEqual(['fries2:9,3'])
    for (const t of mine) {
      const [x, y] = t.split(',').map(Number)
      expect(x).toBeLessThan(14)
      expect(y).toBeLessThan(11)
    }
  })

  it('is off unless asked for: the default run never puts sushi on the menu', () => {
    const r = runJourney(DEFS, 'journey-1', { maxDays: 4 })
    expect(r.state.unlocked).not.toContain('fishSushi')
    expect(r.days.every((d) => d.sushi === null)).toBe(true)
  })

  it('builds both lines and sells both dishes', () => {
    const r = runJourney(DEFS, 'journey-1', { maxDays: 40, sushi: true, chain: true, drinks: true })
    expect(r.failures).toEqual([])
    expect(r.days.some((d) => d.bought.includes('fishSushi'))).toBe(true)
    expect(r.days.some((d) => d.bought.includes('cucumberRoll'))).toBe(true)
    expect(r.days.some((d) => (d.sushi?.fishSushi ?? 0) > 0)).toBe(true)
    expect(r.days.some((d) => (d.sushi?.cucumberRoll ?? 0) > 0)).toBe(true)
  }, 120_000)
})

describe('dessert project (dessert pack)', () => {
  const tilesOf = (cmds: ReturnType<typeof projectList>[number]['cmds']): string[] =>
    cmds.flatMap((c) => (c.type === 'place' ? footprint(c.kind, c.x, c.y, c.dir).map((t) => `${t.x},${t.y}`) : []))

  it('uses tiles no other project uses (but the salad corner it turns into a merger) and fits the 12x9 grid', () => {
    const projects = projectList()
    const dessert = projects.find((p) => p.id === 'dessert')
    expect(dessert).toBeDefined()
    const mine = tilesOf(dessert?.cmds ?? [])
    expect(new Set(mine).size).toBe(mine.length)
    for (const p of projects) {
      if (p.id === 'dessert') continue
      for (const t of tilesOf(p.cmds)) expect(mine.includes(t) && !(p.id === 'salad' && t === '7,0'), `${p.id} also uses ${t}`).toBe(false)
    }
    for (const t of mine) {
      const [x, y] = t.split(',').map(Number)
      expect(x).toBeLessThan(12)
      expect(y).toBeLessThan(9)
    }
    expect(dessert).toMatchObject({ dish: 'iceCream', minWidth: 12, minHeight: 9, needs: ['sandwich'] })
  })

  it('is off unless asked for: the default run never builds a freezer', () => {
    const r = runJourney(DEFS, 'journey-1', { maxDays: 4 })
    expect(Object.values(r.state.buildings).some((b) => b.kind === 'freezer')).toBe(false)
    expect(r.days.every((d) => d.dessert === null)).toBe(true)
  })

  it('builds the line last, keeps ice cream on the menu and sells it on top of dishes', () => {
    const r = runJourney(DEFS, 'journey-1', { maxDays: 30, dessert: true, drinks: true })
    expect(r.failures).toEqual([])
    expect(Object.values(r.state.buildings).filter((b) => b.kind === 'freezer').length).toBe(1)
    expect(r.state.buildings[r.state.tiles[7] as number]).toMatchObject({ kind: 'merger', dir: 2 }) // (7,0)
    const first = r.days.findIndex((d) => d.bought.includes('dessert'))
    expect(first).toBeGreaterThan(0)
    const everythingElse = ['fries', 'salad', 'soup', 'riceBowl', 'sandwich', 'upgrade:plates', 'pass2', 'lemonade']
    for (const id of everythingElse) expect(r.days.findIndex((d) => d.bought.includes(id)), id).toBeLessThanOrEqual(first)
    const onMenu = r.days.filter((d) => d.dessert !== null)
    expect(onMenu.length).toBeGreaterThan(0)
    expect(onMenu.some((d) => (d.dessert?.sold ?? 0) > 0)).toBe(true)
  }, 60000)
})


describe('regulars (GAME_DESIGN 6.8)', () => {
  it('logs the visits, joins and tips of a restaurant run and prints one line', () => {
    const r = runJourney(DEFS, 'journey-1', { maxDays: 14 })
    const stall = r.days.filter((d) => d.tier === 'stall')
    expect(stall.every((d) => d.regulars === null)).toBe(true)
    const logs = r.days.flatMap((d) => (d.regulars === null ? [] : [d.regulars]))
    const sum = (key: 'served' | 'joined' | 'tips' | 'left'): number => logs.reduce((n, x) => n + x[key], 0)
    expect(sum('joined')).toBeGreaterThan(0)
    expect(sum('served')).toBeGreaterThan(0)
    expect(sum('tips')).toBeGreaterThan(0)
    expect(logs[logs.length - 1].count).toBe(sum('joined') - sum('left'))
    expect(r.failures).toEqual([])
    const lines = formatJourneyTable([r]).filter((l) => l.startsWith('regulars:'))
    expect(lines).toHaveLength(1)
    expect(lines[0]).toContain('regulars-3 in 1 of 1 seeds')
  })
})
