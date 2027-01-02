// Tests for the save format (plan Step 17). persist tests may import only src/sim (not src/content),
// so the fixture is an inline Defs with a fries line (pantry -> chopper -> fryer -> pass) built through
// the real sim commands. Checked: save -> load keeps stateHash for a fresh game, a mid-service state
// (items on belts, a station working, shelf dishes, waiting customers) and an expanded restaurant that
// has won; a loaded save run N more ticks equals a never-saved run (so the rng state is persisted);
// and every kind of damaged input is rejected with a reason and never throws.

import { describe, expect, it } from 'vitest'
import { applyCommand } from '../sim/commands.ts'
import { chainReady, DEFS as CHAIN_DEFS, must as chainMust } from '../sim/chainKit.ts'
import { blueprintOf } from '../sim/blueprint.ts'
import { createGame } from '../sim/game.ts'
import { stateHash } from '../sim/hash.ts'
import { runTicks } from '../sim/tick.ts'
import type { BuildingDef, BuildingKind, Command, Defs, GameState } from '../sim/types.ts'
import { CORRUPT_KEY, loadSave, SAVE_KEY, serializeSave } from './save.ts'

function bd(kind: BuildingKind, cost: number, extra: Partial<BuildingDef> = {}): BuildingDef {
  return { kind, name: kind, emoji: '?', cost, requiresTier: 'stall', tiles: 1, placeable: true, ...extra }
}

const DEFS: Defs = {
  items: {
    potato: { id: 'potato', name: 'Potato', emoji: '', kind: 'raw', cost: 30 },
    potatoStrips: { id: 'potatoStrips', name: 'Strips', emoji: '', kind: 'processed' },
    fries: { id: 'fries', name: 'Fries', emoji: '', kind: 'dish', spoilTicks: 300 },
    soup: { id: 'soup', name: 'Soup', emoji: '', kind: 'dish', spoilTicks: 300 },
  },
  buildings: {
    belt: bd('belt', 100, { fast: { cost: 300, requiresTier: 'restaurant' } }),
    pantry: bd('pantry', 1000),
    splitter: bd('splitter', 800),
    merger: bd('merger', 800),
    filter: bd('filter', 1200),
    chopper: bd('chopper', 2500),
    fryer: bd('fryer', 4000, { pro: { cost: 8000, requiresTier: 'restaurant' } }),
    stove: bd('stove', 6000),
    blender: bd('blender', 5000),
    oven: bd('oven', 7000, { pro: { cost: 14000, requiresTier: 'restaurant' } }),
    freezer: bd('freezer', 6000),
    boiler: bd('boiler', 6500),
    assembler: bd('assembler', 5000, { tiles: 2 }),
    pass: bd('pass', 0, { placeable: false }),
    bin: bd('bin', 500),
  },
  stationRecipes: [
    { station: 'chopper', input: 'potato', output: 'potatoStrips', ticks: 20 },
    { station: 'fryer', input: 'potatoStrips', output: 'fries', ticks: 40 },
  ],
  dishes: {
    fries: { id: 'fries', name: 'Fries', emoji: '', refPrice: 300, popularity: 3, startsUnlocked: true, unlockCost: 0 },
    // Nothing in the fixture cooks soup, so customers who want it keep waiting.
    soup: { id: 'soup', name: 'Soup', emoji: '', refPrice: 300, popularity: 3, startsUnlocked: true, unlockCost: 0 },
  },
  goals: [
    {
      id: 'g1',
      tier: 'stall',
      label: 'Always done',
      unit: 'count',
      check: () => ({ done: true, current: 1, target: 1 }),
    },
  ],
  expansions: [{ width: 10, height: 8, cost: 10000, requiresTier: 'stall' }],
}

function must(s: GameState, cmd: Command): GameState {
  const out = applyCommand(s, DEFS, cmd)
  if (!out.result.ok) throw new Error(`command failed: ${out.result.reason}`)
  return out.state
}

const east = (kind: 'belt' | 'chopper' | 'fryer', x: number): Command => ({ type: 'place', kind, x, y: 2, dir: 1 })

/** Fries line along y = 2 with service open. */
function friesService(): GameState {
  let s = createGame(DEFS, 'save-test')
  for (const c of [east('belt', 1), east('chopper', 2), east('belt', 3), east('fryer', 4), east('belt', 5), east('belt', 6)]) {
    s = must(s, c)
  }
  s = must(s, { type: 'setMenu', dishes: ['fries', 'soup'] })
  return must(s, { type: 'openService' })
}

/** Run until items are on belts, a station is working, a dish is on the shelf and a customer waits. */
function midService(): GameState {
  let s = friesService()
  for (let i = 0; i < 2000; i += 1) {
    s = runTicks(s, DEFS, 1)
    const all = Object.values(s.buildings)
    const onBelt = all.some((b) => b.kind === 'belt' && b.slots.some((x) => x !== null))
    const working = all.some((b) => b.kind === 'fryer' && b.progress > 0)
    const shelf = all.some((b) => b.kind === 'pass' && b.shelf.length > 0)
    if (onBelt && working && shelf && s.waiting.length > 0) return s
  }
  throw new Error('fixture never reached a busy mid-service state')
}

function roundTrip(s: GameState): GameState {
  const loaded = loadSave(serializeSave(s, '2026-11-20T10:00:00.000Z'))
  if (!loaded.ok) throw new Error(`load failed: ${loaded.reason}`)
  return loaded.state
}

function expectRejected(raw: string, part?: string): void {
  const r = loadSave(raw)
  expect(r.ok).toBe(false)
  if (!r.ok) {
    expect(r.reason.length).toBeGreaterThan(0)
    if (part !== undefined) expect(r.reason).toContain(part)
  }
}

/** Serialize `s`, let `edit` damage the parsed envelope, and return the JSON text. */
function damaged(s: GameState, edit: (env: { version: unknown; savedAt: unknown; state: Record<string, unknown> }) => void): string {
  const env = JSON.parse(serializeSave(s, 'now')) as { version: unknown; savedAt: unknown; state: Record<string, unknown> }
  edit(env)
  return JSON.stringify(env)
}

describe('save keys', () => {
  it('uses the versioned key and a .corrupt twin', () => {
    expect(SAVE_KEY).toBe('kitchen-line.save.v1')
    expect(CORRUPT_KEY).toBe('kitchen-line.save.v1.corrupt')
  })
})

describe('round trip', () => {
  it('keeps the hash of a fresh game', () => {
    const s = createGame(DEFS, 'fresh')
    expect(stateHash(roundTrip(s))).toBe(stateHash(s))
  })

  it('keeps the hash of a busy mid-service state', () => {
    const s = midService()
    const text = serializeSave(s, 'x')
    expect(text).toContain('"waiting"')
    expect(stateHash(roundTrip(s))).toBe(stateHash(s))
  })

  it('still loads an old save that has the old goal 5 id (menu-5) in goalsDone', () => {
    const s = createGame(DEFS, 'old')
    s.goalsDone = ['first-dish', 'menu-5']
    expect(roundTrip(s).goalsDone).toEqual(['first-dish', 'menu-5'])
  })

  it('keeps the hash of an expanded restaurant that has won', () => {
    let s = createGame(DEFS, 'rest')
    s.goalsDone = ['g1']
    s.money = 100000
    s = must(s, { type: 'upgradeTier' })
    s = must(s, { type: 'buyExpansion' })
    s.won = true
    s.phase = 'won'
    s.totals = { served: 640, profit: 98000, days: 12 }
    s.prevDay = structuredClone(s.today)
    s.lastDay = structuredClone(s.today)
    expect(s.tier).toBe('restaurant')
    expect(s.width).toBe(10)
    expect(stateHash(roundTrip(s))).toBe(stateHash(s))
    expect(roundTrip(s)).toMatchObject({ won: true, tier: 'restaurant', expansion: 1, width: 10, height: 8 })
  })

  it('keeps the bought upgrades; a save without them (an older one) still loads', () => {
    const s = createGame(DEFS, 'up')
    expect('upgrades' in roundTrip(s)).toBe(false)
    s.upgrades = ['tables', 'sign']
    expect(roundTrip(s).upgrades).toEqual(['tables', 'sign'])
    s.tierProfitStart = 12345
    expect(roundTrip(s).tierProfitStart).toBe(12345)
    delete s.tierProfitStart
    expect(stateHash(roundTrip(s))).toBe(stateHash(s))
    delete s.upgrades
    expect(loadSave(serializeSave(s, 'x')).ok).toBe(true)
  })

  it('a saved and loaded run equals a never-saved run of the same total ticks', () => {
    const start = midService()
    const straight = runTicks(structuredClone(start), DEFS, 900)
    const resumed = runTicks(roundTrip(runTicks(structuredClone(start), DEFS, 400)), DEFS, 500)
    expect(stateHash(resumed)).toBe(stateHash(straight))
    const loadedAtStart = runTicks(roundTrip(start), DEFS, 900)
    expect(stateHash(loadedAtStart)).toBe(stateHash(straight))
  })

  it('covers a summary state after a whole day', () => {
    const s = runTicks(friesService(), DEFS, 2400)
    expect(s.phase).toBe('summary')
    expect(stateHash(roundTrip(s))).toBe(stateHash(s))
  })
})

describe('rejection', () => {
  const s = midService()
  const pass = Object.values(s.buildings).find((b) => b.kind === 'pass')

  it('rejects text that is not JSON, truncated JSON and non-objects', () => {
    const text = serializeSave(s, 'x')
    expectRejected('', 'JSON')
    expectRejected('not json', 'JSON')
    expectRejected(text.slice(0, Math.floor(text.length / 2)), 'JSON')
    expectRejected('null', 'expected an object')
    expectRejected('[1,2]', 'expected an object')
    expectRejected('42')
  })

  it('rejects a wrong or missing version', () => {
    expectRejected(damaged(s, (e) => (e.version = 2)), 'version')
    expectRejected(damaged(s, (e) => delete (e as { version?: unknown }).version), 'version')
    expectRejected(damaged(s, (e) => (e.state.version = 2)), 'state.version')
  })

  it('rejects a missing savedAt or state', () => {
    expectRejected(damaged(s, (e) => delete (e as { savedAt?: unknown }).savedAt), 'savedAt')
    expectRejected(damaged(s, (e) => delete (e as { state?: unknown }).state), 'state')
  })

  it('rejects any missing top-level field of the state', () => {
    for (const key of Object.keys(s)) {
      expectRejected(damaged(s, (e) => delete e.state[key]), key)
    }
  })

  it('rejects wrong types and non-integers', () => {
    expectRejected(damaged(s, (e) => (e.state.money = '100')), 'state.money')
    expectRejected(damaged(s, (e) => (e.state.money = 1.5)), 'state.money')
    expectRejected(damaged(s, (e) => (e.state.tick = -1)), 'state.tick')
    expectRejected(damaged(s, (e) => (e.state.day = 0)), 'state.day')
    expectRejected(damaged(s, (e) => (e.state.phase = 'paused')), 'state.phase')
    expectRejected(damaged(s, (e) => (e.state.tier = 'palace')), 'state.tier')
    expectRejected(damaged(s, (e) => (e.state.won = 'yes')), 'state.won')
    expectRejected(damaged(s, (e) => (e.state.waiting = {})), 'state.waiting')
    expectRejected(damaged(s, (e) => (e.state.repAtDayStart = null)), 'repAtDayStart')
    expectRejected(damaged(s, (e) => (e.state.goalsDone = [1])), 'goalsDone')
    expectRejected(damaged(s, (e) => (e.state.upgrades = 'tables')), 'state.upgrades')
    expectRejected(damaged(s, (e) => (e.state.upgrades = [1])), 'state.upgrades')
    expectRejected(damaged(s, (e) => (e.state.tierProfitStart = 1.5)), 'state.tierProfitStart')
    expectRejected(damaged(s, (e) => (e.state.tierProfitStart = '5')), 'state.tierProfitStart')
    expectRejected(damaged(s, (e) => (e.state.totals = { served: 1 })), 'totals')
  })

  it('rejects a bad rng state', () => {
    expectRejected(damaged(s, (e) => delete (e.state.rng as Record<string, unknown>).reviews), 'rng.reviews')
    expectRejected(damaged(s, (e) => ((e.state.rng as { arrivals: { a: unknown } }).arrivals.a = -1)), 'rng.arrivals.a')
    expectRejected(damaged(s, (e) => ((e.state.rng as { arrivals: { a: unknown } }).arrivals.a = 2 ** 32)), 'rng.arrivals.a')
    expectRejected(damaged(s, (e) => ((e.state.rng as { arrivals: { spare: unknown } }).arrivals.spare = 'x')), 'spare')
  })

  it('rejects a tiles length mismatch and a changed grid size', () => {
    expectRejected(damaged(s, (e) => (e.state.tiles as unknown[]).pop()), 'tiles')
    expectRejected(damaged(s, (e) => (e.state.width = 9)), 'tiles')
    expectRejected(damaged(s, (e) => (e.state.width = 1000)), 'grid')
  })

  it('rejects a tile that points at a missing building', () => {
    expectRejected(
      damaged(s, (e) => {
        const tiles = e.state.tiles as (number | null)[]
        tiles[tiles.findIndex((t) => t === null)] = 99
      }),
      'missing building 99',
    )
  })

  it('rejects building problems', () => {
    const first = Object.keys(s.buildings)[0]
    const buildings = (e: { state: Record<string, unknown> }): Record<string, Record<string, unknown>> =>
      e.state.buildings as Record<string, Record<string, unknown>>
    expectRejected(damaged(s, (e) => (buildings(e)[first].x = 99)), 'outside')
    expectRejected(damaged(s, (e) => (buildings(e)[first].kind = 'toaster')), 'kind')
    expectRejected(damaged(s, (e) => (buildings(e)[first].dir = 4)), 'dir')
    expectRejected(damaged(s, (e) => (buildings(e)[first].id = 77)), 'id')
    expectRejected(damaged(s, (e) => (buildings(e)[first].status = 'on fire')), 'status')
    expectRejected(damaged(s, (e) => delete buildings(e)[first].onlineAt), 'onlineAt')
    expectRejected(damaged(s, (e) => (e.state.nextId = 1)), 'nextId')
    // A building whose tile is not in `tiles`.
    expectRejected(damaged(s, (e) => ((e.state.tiles as (number | null)[]).fill(null))), 'building')
  })

  it('rejects broken items, shelves and customers', () => {
    expect(pass).toBeDefined()
    const passId = String(pass?.id)
    const buildings = (e: { state: Record<string, unknown> }): Record<string, Record<string, unknown>> =>
      e.state.buildings as Record<string, Record<string, unknown>>
    expectRejected(damaged(s, (e) => (buildings(e)[passId].shelf = [{ id: 1, type: '', bornTick: 0 }])), 'shelf')
    expectRejected(damaged(s, (e) => (buildings(e)[passId].shelf = [{ id: 1, type: 'fries' }])), 'bornTick')
    expectRejected(damaged(s, (e) => (buildings(e)[passId].shelf = 'full')), 'shelf')
    expectRejected(damaged(s, (e) => ((e.state.waiting as Record<string, unknown>[])[0].price = 'cheap')), 'price')
    expectRejected(damaged(s, (e) => ((e.state.waiting as Record<string, unknown>[])[0].prefs = 'fries')), 'prefs')
    expectRejected(damaged(s, (e) => ((e.state.today as Record<string, unknown>).byDish = [])), 'byDish')
    expectRejected(damaged(s, (e) => ((e.state.today as Record<string, unknown>).spoiledByItem = { potato: 1.5 })), 'spoiledByItem')
    expectRejected(damaged(s, (e) => (e.state.events = [{ tick: 1 }])), 'events')
  })

  it('never throws, whatever it is given', () => {
    const odd: unknown[] = [undefined, null, 0, {}, [], '{"version":1}', '{"version":1,"savedAt":"x","state":null}', '{"__proto__":{}}']
    for (const raw of odd) {
      const r = loadSave(raw as string)
      expect(r.ok).toBe(false)
    }
  })
})

describe('paused pantries', () => {
  const pantryOf = (s: GameState) => Object.values(s.buildings).find((b) => b.kind === 'pantry')
  const buildingsOf = (e: { state: Record<string, unknown> }): Record<string, Record<string, unknown>> =>
    e.state.buildings as Record<string, Record<string, unknown>>

  it('keeps a paused pantry through a save and load', () => {
    const s = must(friesService(), { type: 'setPantriesPaused', paused: true })
    const loaded = roundTrip(s)
    expect(stateHash(loaded)).toBe(stateHash(s))
    const p = pantryOf(loaded)
    expect(p?.kind === 'pantry' && p.paused).toBe(true)
  })

  it('loads an old save whose pantries have no paused field (they run)', () => {
    const s = midService()
    const id = String(pantryOf(s)?.id)
    const text = damaged(s, (e) => {
      expect(buildingsOf(e)[id]).not.toHaveProperty('paused')
      delete buildingsOf(e)[id].paused
    })
    const r = loadSave(text)
    expect(r.ok).toBe(true)
    if (r.ok) expect(stateHash(r.state)).toBe(stateHash(s))
  })

  it('rejects a paused value that is not true or false', () => {
    const s = friesService()
    const id = String(pantryOf(s)?.id)
    const set = (v: unknown) => damaged(s, (e) => (buildingsOf(e)[id].paused = v))
    expectRejected(set('yes'), 'paused')
    expectRejected(set(1), 'paused')
    expectRejected(set(null), 'paused')
    expect(loadSave(set(false)).ok).toBe(true)
  })

  it('accepts the paused status', () => {
    const s = must(friesService(), { type: 'setPantriesPaused', paused: true })
    const ticked = runTicks(s, DEFS, 5)
    expect(pantryOf(ticked)?.status).toBe('paused')
    expect(stateHash(roundTrip(ticked))).toBe(stateHash(ticked))
  })
})

describe('overnight waste stats', () => {
  it('round trips the new stats', () => {
    let s = friesService()
    s = runTicks(s, DEFS, 2400)
    expect(s.phase).toBe('summary')
    expect(s.lastDay?.wasteOvernight).toBeGreaterThan(0)
    expect(stateHash(roundTrip(s))).toBe(stateHash(s))
  })

  it('loads an old save without them (0 and none) and rejects wrong types', () => {
    const s = runTicks(friesService(), DEFS, 2400)
    const strip = (e: { state: Record<string, unknown> }): void => {
      for (const k of ['today', 'lastDay', 'prevDay']) {
        const d = e.state[k] as Record<string, unknown> | null
        if (d !== null) {
          delete d.wasteOvernight
          delete d.overnightByItem
        }
      }
    }
    const r = loadSave(damaged(s, strip))
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.state.lastDay?.wasteOvernight).toBe(0)
      expect(r.state.lastDay?.overnightByItem).toEqual({})
      expect(r.state.today.wasteOvernight).toBe(0)
    }
    expectRejected(damaged(s, (e) => ((e.state.today as Record<string, unknown>).wasteOvernight = 'many')), 'wasteOvernight')
    expectRejected(damaged(s, (e) => ((e.state.today as Record<string, unknown>).overnightByItem = { potato: 1.5 })), 'overnightByItem')
  })
})

describe('pro stations', () => {
  const fryerOf = (s: GameState) => Object.values(s.buildings).find((b) => b.kind === 'fryer')
  const buildingsOf = (e: { state: Record<string, unknown> }): Record<string, Record<string, unknown>> =>
    e.state.buildings as Record<string, Record<string, unknown>>

  function proService(): GameState {
    let s: GameState = { ...createGame(DEFS, 'save-pro'), tier: 'restaurant' }
    for (const c of [east('belt', 1), east('chopper', 2), east('belt', 3), east('belt', 5), east('belt', 6)]) s = must(s, c)
    s = must(s, { type: 'place', kind: 'fryer', x: 4, y: 2, dir: 1, config: { pro: true } })
    s = must(s, { type: 'setMenu', dishes: ['fries', 'soup'] })
    return runTicks(must(s, { type: 'openService' }), DEFS, 300)
  }

  it('keeps a pro fryer through a save and load', () => {
    const s = proService()
    const loaded = roundTrip(s)
    expect(stateHash(loaded)).toBe(stateHash(s))
    const f = fryerOf(loaded)
    expect(f?.kind === 'fryer' && f.pro).toBe(true)
    expect(stateHash(runTicks(loaded, DEFS, 200))).toBe(stateHash(runTicks(s, DEFS, 200)))
  })

  it('loads an old save whose stations have no pro field (they are base stations)', () => {
    const s = midService()
    const id = String(fryerOf(s)?.id)
    const text = damaged(s, (e) => expect(buildingsOf(e)[id]).not.toHaveProperty('pro'))
    const r = loadSave(text)
    expect(r.ok).toBe(true)
    if (r.ok) expect(stateHash(r.state)).toBe(stateHash(s))
  })

  it('rejects a pro value that is not true or false, and a pro chopper', () => {
    const s = proService()
    const id = String(fryerOf(s)?.id)
    const set = (v: unknown) => damaged(s, (e) => (buildingsOf(e)[id].pro = v))
    expectRejected(set('yes'), 'pro')
    expectRejected(set(1), 'pro')
    expect(loadSave(set(false)).ok).toBe(true)
    const chopper = String(Object.values(s.buildings).find((b) => b.kind === 'chopper')?.id)
    expectRejected(damaged(s, (e) => (buildingsOf(e)[chopper].pro = true)), 'pro')
  })
})

describe('food critics', () => {
  it('round-trips a critic customer, the day result and tierDay; old saves without them load', () => {
    const s = createGame(DEFS, 'demo')
    s.tier = 'restaurant'
    s.tierDay = 3
    s.today.critic = { stars: 4, served: true, dish: 'fries' }
    s.waiting = [{ id: 1_000_000_005, arriveTick: 5, prefs: ['fries'], budget: 360, patience: 240, dish: 'fries', price: 300, critic: true }]
    const back = loadSave(serializeSave(s, 'x'))
    expect(back.ok).toBe(true)
    if (back.ok) expect(stateHash(back.state)).toBe(stateHash(s))
    expect(loadSave(serializeSave(createGame(DEFS, 'demo'), 'x')).ok).toBe(true)
  })
  it('round-trips writeUpDay; rejects a bad one', () => {
    const s = createGame(DEFS, 'demo')
    s.writeUpDay = 5
    const back = loadSave(serializeSave(s, 'x'))
    expect(back.ok && back.state.writeUpDay).toBe(5)
    s.writeUpDay = 0
    expect(loadSave(serializeSave(s, 'x')).ok).toBe(false)
    s.writeUpDay = 2.5
    expect(loadSave(serializeSave(s, 'x')).ok).toBe(false)
  })
  it('round-trips the prestige tier; rejects a bad one; a state without it loads', () => {
    const s = createGame(DEFS, 'demo')
    expect(loadSave(serializeSave(s, 'x')).ok).toBe(true)
    s.prestige = 2
    const back = loadSave(serializeSave(s, 'x'))
    expect(back.ok && back.state.prestige).toBe(2)
    for (const bad of [-1, 9, 1.5]) {
      s.prestige = bad
      expect(loadSave(serializeSave(s, 'x')).ok, String(bad)).toBe(false)
    }
  })
  it('rejects a malformed critic result', () => {
    const s = createGame(DEFS, 'demo')
    ;(s.today as unknown as Record<string, unknown>).critic = { stars: 'x', served: true, dish: null }
    expect(loadSave(serializeSave(s, 'x')).ok).toBe(false)
  })
})

describe('chain stage (branches)', () => {
  /** A chain-ready kitchen with one branch that has had a night: every optional chain field is present. */
  function chainState(): GameState {
    let s = chainReady()
    s = chainMust(s, { type: 'openBranch' })
    s = runTicks(chainMust(s, { type: 'openService' }), CHAIN_DEFS, 2400)
    return s
  }
  const text = (s: GameState): string => serializeSave(s, 'x')
  const edited = (s: GameState, f: (state: Record<string, any>) => void): string => {
    const e = JSON.parse(text(s)) as { state: Record<string, any> }
    f(e.state)
    return JSON.stringify(e)
  }
  const reasonOf = (raw: string): string => {
    const r = loadSave(raw)
    return r.ok ? 'loaded' : r.reason
  }

  it('round-trips the branches, chainProfit, chainWon and the day rows with the same hash', () => {
    const s = chainState()
    s.chainWon = true
    expect(s.branches).toHaveLength(1)
    expect(s.chainProfit).toBeDefined()
    expect(s.lastDay?.branches).toHaveLength(1)
    const back = loadSave(text(s))
    expect(back.ok).toBe(true)
    if (back.ok) expect(stateHash(back.state)).toBe(stateHash(s))
  })

  it('loads an old save that has none of the chain fields', () => {
    const s = chainState()
    const raw = edited(s, (st) => {
      delete st.branches
      delete st.chainProfit
      delete st.chainWon
      for (const d of [st.today, st.lastDay, st.prevDay]) if (d !== null) delete d.branches
    })
    expect(loadSave(raw).ok).toBe(true)
  })

  it('round-trips a game after closing a branch, including the last one', () => {
    const build = chainMust(chainState(), { type: 'dismissSummary' })
    const out = applyCommand(build, CHAIN_DEFS, { type: 'closeBranch', id: build.branches![0].id })
    expect(out.result.ok).toBe(true)
    expect('branches' in out.state).toBe(false)
    const r = loadSave(serializeSave(out.state, '2026-11-25T00:00:00Z'))
    expect(r.ok && stateHash(r.state)).toBe(stateHash(out.state))
  })

  it('rejects a corrupt blueprint and names where', () => {
    const s = chainState()
    expect(reasonOf(edited(s, (st) => (st.branches[0].blueprint.tiles = [])))).toContain('state.branches[0].blueprint.tiles')
    const firstId = Object.keys(s.branches?.[0].blueprint.buildings ?? {})[0]
    expect(reasonOf(edited(s, (st) => (st.branches[0].blueprint.buildings[firstId].kind = 'toaster')))).toContain(
      `state.branches[0].blueprint.buildings.${firstId}.kind`,
    )
    expect(reasonOf(edited(s, (st) => (st.branches[0].blueprint.tiles[0] = 999)))).toContain('state.branches[0].blueprint.tiles[0]')
    expect(reasonOf(edited(s, (st) => delete st.branches[0].blueprint.menu))).toContain('state.branches[0].blueprint.menu')
    expect(reasonOf(edited(s, (st) => (st.branches[0].blueprint.width = 500)))).toContain('state.branches[0].blueprint.width')
  })

  it('rejects a malformed branch, expectation, profit total, win flag or day row', () => {
    const s = chainState()
    expect(reasonOf(edited(s, (st) => (st.branches[0].id = 0)))).toContain('state.branches[0].id')
    expect(reasonOf(edited(s, (st) => st.branches.push(structuredClone(st.branches[0]))))).toContain('duplicates branch')
    expect(reasonOf(edited(s, (st) => (st.branches[0].areaId = '')))).toContain('state.branches[0].areaId')
    expect(reasonOf(edited(s, (st) => (st.branches[0].expected.profit = 'a lot')))).toContain('state.branches[0].expected.profit')
    expect(reasonOf(edited(s, (st) => delete st.branches[0].expected))).toContain('state.branches[0].expected')
    expect(reasonOf(edited(s, (st) => (st.branches = {})))).toContain('state.branches')
    expect(reasonOf(edited(s, (st) => (st.chainProfit = 1.5)))).toContain('state.chainProfit')
    expect(reasonOf(edited(s, (st) => (st.chainWon = false)))).toContain('state.chainWon')
    expect(reasonOf(edited(s, (st) => (st.lastDay.branches[0].net = 'x')))).toContain('state.lastDay.branches[0].net')
  })
})

describe('stallKit (starter kitchen, optional)', () => {
  it('round-trips a restaurant state with its stall kitchen, and rejects a damaged kit', () => {
    const s = chainReady()
    s.stallKit = blueprintOf(s, CHAIN_DEFS)
    const r = loadSave(serializeSave(s, '2026-11-24T00:00:00Z'))
    expect(r.ok && stateHash(r.state)).toBe(stateHash(s))
    const bad = JSON.parse(serializeSave(s, 'x')) as { state: { stallKit: { tiles: unknown[] } } }
    bad.state.stallKit.tiles = []
    const rejected = loadSave(JSON.stringify(bad))
    expect(rejected.ok).toBe(false)
    if (!rejected.ok) expect(rejected.reason).toContain('state.stallKit.tiles')
  })

  it('a state without the field loads (older saves)', () => {
    const s = chainReady()
    expect('stallKit' in s).toBe(false)
    expect(loadSave(serializeSave(s, 'x')).ok).toBe(true)
  })
})


describe('blender', () => {
  const buildingsOf = (e: { state: Record<string, unknown> }): Record<string, Record<string, unknown>> =>
    e.state.buildings as Record<string, Record<string, unknown>>

  function blenderState(): GameState {
    let s: GameState = { ...createGame(DEFS, 'save-blender'), tier: 'restaurant' }
    s = must(s, { type: 'place', kind: 'blender', x: 2, y: 4, dir: 1 })
    return s
  }

  it('keeps a blender through a save and load', () => {
    const s = blenderState()
    const loaded = roundTrip(s)
    expect(stateHash(loaded)).toBe(stateHash(s))
    expect(Object.values(loaded.buildings).some((b) => b.kind === 'blender')).toBe(true)
  })

  it('rejects a pro blender', () => {
    const s = blenderState()
    const id = String(Object.values(s.buildings).find((b) => b.kind === 'blender')?.id)
    expectRejected(damaged(s, (e) => (buildingsOf(e)[id].pro = true)), 'pro')
  })
})

describe('freezer', () => {
  const buildingsOf = (e: { state: Record<string, unknown> }): Record<string, Record<string, unknown>> =>
    e.state.buildings as Record<string, Record<string, unknown>>

  function freezerState(): GameState {
    let s: GameState = { ...createGame(DEFS, 'save-freezer'), tier: 'restaurant' }
    s = must(s, { type: 'place', kind: 'freezer', x: 2, y: 4, dir: 1 })
    return s
  }

  it('keeps a freezer through a save and load', () => {
    const s = freezerState()
    const loaded = roundTrip(s)
    expect(stateHash(loaded)).toBe(stateHash(s))
    expect(Object.values(loaded.buildings).some((b) => b.kind === 'freezer')).toBe(true)
  })

  it('rejects a pro freezer', () => {
    const s = freezerState()
    const id = String(Object.values(s.buildings).find((b) => b.kind === 'freezer')?.id)
    expectRejected(damaged(s, (e) => (buildingsOf(e)[id].pro = true)), 'pro')
  })
})

describe('boiler', () => {
  const buildingsOf = (e: { state: Record<string, unknown> }): Record<string, Record<string, unknown>> =>
    e.state.buildings as Record<string, Record<string, unknown>>

  function boilerState(): GameState {
    let s: GameState = { ...createGame(DEFS, 'save-boiler'), tier: 'restaurant' }
    s = must(s, { type: 'place', kind: 'boiler', x: 2, y: 4, dir: 1 })
    return s
  }

  it('keeps a boiler through a save and load', () => {
    const s = boilerState()
    const loaded = roundTrip(s)
    expect(stateHash(loaded)).toBe(stateHash(s))
    expect(Object.values(loaded.buildings).some((b) => b.kind === 'boiler')).toBe(true)
  })

  it('rejects a pro boiler', () => {
    const s = boilerState()
    const id = String(Object.values(s.buildings).find((b) => b.kind === 'boiler')?.id)
    expectRejected(damaged(s, (e) => (buildingsOf(e)[id].pro = true)), 'pro')
  })
})

describe('oven', () => {
  const buildingsOf = (e: { state: Record<string, unknown> }): Record<string, Record<string, unknown>> =>
    e.state.buildings as Record<string, Record<string, unknown>>

  function ovenState(): GameState {
    let s: GameState = { ...createGame(DEFS, 'save-oven'), tier: 'restaurant' }
    s = must(s, { type: 'place', kind: 'oven', x: 2, y: 4, dir: 1 })
    return s
  }

  it('keeps an oven through a save and load', () => {
    const s = ovenState()
    const loaded = roundTrip(s)
    expect(stateHash(loaded)).toBe(stateHash(s))
    expect(Object.values(loaded.buildings).some((b) => b.kind === 'oven')).toBe(true)
  })

  it('keeps a pro oven through a save and load', () => {
    let s: GameState = { ...createGame(DEFS, 'save-pro-oven'), tier: 'restaurant', money: 20000 }
    s = must(s, { type: 'place', kind: 'oven', x: 2, y: 4, dir: 1, config: { pro: true } })
    const loaded = roundTrip(s)
    expect(stateHash(loaded)).toBe(stateHash(s))
    expect(Object.values(loaded.buildings).find((b) => b.kind === 'oven')).toMatchObject({ pro: true })
  })

  it('rejects a pro flag that is not a boolean', () => {
    const s = ovenState()
    const id = String(Object.values(s.buildings).find((b) => b.kind === 'oven')?.id)
    expectRejected(damaged(s, (e) => (buildingsOf(e)[id].pro = 'yes')), 'pro')
  })
})

describe('add-on stats (optional)', () => {
  const todayOf = (e: { state: Record<string, unknown> }): Record<string, unknown> => e.state.today as Record<string, unknown>

  it('round-trips the add-on stats and loads a day without them', () => {
    const s = midService()
    expect(todayOf({ state: s as unknown as Record<string, unknown> })).not.toHaveProperty('addOnsSold')
    const withStats: GameState = { ...s, today: { ...s.today, addOnsSold: 3, addOnRevenue: 750 } }
    const loaded = roundTrip(withStats)
    expect(loaded.today.addOnsSold).toBe(3)
    expect(loaded.today.addOnRevenue).toBe(750)
    expect(stateHash(loaded)).toBe(stateHash(withStats))
    expect(roundTrip(s).today).not.toHaveProperty('addOnsSold')
  })

  it('rejects a bad add-on count', () => {
    const s = midService()
    expectRejected(damaged(s, (e) => (todayOf(e).addOnsSold = -1)), 'addOnsSold')
    expectRejected(damaged(s, (e) => (todayOf(e).addOnRevenue = 'lots')), 'addOnRevenue')
  })
})

describe('catering order (optional)', () => {
  const order = { day: 4, dish: 'fries', qty: 8, delivered: 3, dueTick: 1380, pay: 300, bonus: 1200, revenue: 900, status: 'open' as const }
  const stateOf = (e: { state: Record<string, unknown> }): Record<string, unknown> => e.state

  it('round-trips an open order and a day summary, and loads a state without them', () => {
    const s = midService()
    expect(s.catering).toBeUndefined()
    expect(roundTrip(s)).not.toHaveProperty('catering')
    const withOrder: GameState = {
      ...s,
      catering: order,
      today: { ...s.today, catering: { dish: 'fries', qty: 8, delivered: 8, done: true, revenue: 3000 } },
    }
    const loaded = roundTrip(withOrder)
    expect(loaded.catering).toEqual(order)
    expect(loaded.today.catering).toEqual({ dish: 'fries', qty: 8, delivered: 8, done: true, revenue: 3000 })
    expect(stateHash(loaded)).toBe(stateHash(withOrder))
  })

  it('rejects a bad status, a bad number and a bad day summary', () => {
    const s = { ...midService(), catering: order }
    expectRejected(damaged(s, (e) => ((stateOf(e).catering as Record<string, unknown>).status = 'late')), 'catering')
    expectRejected(damaged(s, (e) => ((stateOf(e).catering as Record<string, unknown>).delivered = -1)), 'catering')
    expectRejected(damaged(s, (e) => ((stateOf(e).catering as Record<string, unknown>).qty = 2.5)), 'catering')
    const t = { ...midService(), today: { ...midService().today, catering: { dish: 'fries', qty: 8, delivered: 8, done: true, revenue: 3000 } } }
    expectRejected(damaged(t, (e) => ((e.state.today as Record<string, unknown>).catering = { dish: 'fries', qty: 8, delivered: 8, done: 'yes', revenue: 1 })), 'catering')
  })

  it('round-trips a two-dish order and its day summary, and rejects a bad second line', () => {
    const pair = { ...order, second: { dish: 'salad', qty: 5, delivered: 2, pay: 450 } }
    const s = midService()
    const withPair: GameState = {
      ...s,
      catering: pair,
      today: { ...s.today, catering: { dish: 'fries', qty: 8, delivered: 8, done: false, revenue: 3000, second: { dish: 'salad', qty: 5, delivered: 2 } } },
    }
    const loaded = roundTrip(withPair)
    expect(loaded.catering).toEqual(pair)
    expect(loaded.today.catering?.second).toEqual({ dish: 'salad', qty: 5, delivered: 2 })
    expectRejected(damaged(withPair, (e) => ((stateOf(e).catering as { second: Record<string, unknown> }).second.qty = 1.5)), 'catering')
    expectRejected(damaged(withPair, (e) => ((e.state.today as { catering: { second: Record<string, unknown> } }).catering.second.delivered = -2)), 'catering')
  })
})

describe('branch manager and local menu', () => {
  function managed(): GameState {
    let s = chainMust(chainReady(), { type: 'openBranch' })
    s = chainMust(s, { type: 'setManager', id: s.branches![0].id, hired: true })
    s = chainMust(s, { type: 'setBranchMenu', id: s.branches![0].id, off: [], pricePercent: 110 })
    return runTicks(chainMust(s, { type: 'openService' }), CHAIN_DEFS, 2400)
  }

  it('round-trips with the same hash', () => {
    const s = managed()
    expect(s.lastDay?.branches?.[0].wage).toBeGreaterThan(0)
    const r = loadSave(serializeSave(s, 'x'))
    expect(r.ok && stateHash(r.state)).toBe(stateHash(s))
  })

  it('rejects damaged fields', () => {
    const bad = (f: (b: Record<string, any>) => void): boolean => {
      const e = JSON.parse(serializeSave(managed(), 'x')) as { state: Record<string, any> }
      f(e.state.branches[0])
      return loadSave(JSON.stringify(e)).ok
    }
    expect(bad((b) => (b.manager = false))).toBe(false)
    expect(bad((b) => (b.local.pricePercent = 120))).toBe(false)
    expect(bad((b) => (b.local.off = [1]))).toBe(false)
  })
})

describe('regulars (GAME_DESIGN 6.8)', () => {
  /** A restaurant mid-service with a regular waiting and every new field set. */
  function withRegulars(): GameState {
    const s: GameState = { ...createGame(DEFS, 'save-regulars'), tier: 'restaurant', day: 9, phase: 'service' }
    s.regulars = [{ id: 7, name: 'Mia', dish: 'fries', hearts: 2 }]
    s.waiting = [{ id: 2_000_000_007, arriveTick: 5, prefs: ['fries'], budget: 390, patience: 300, dish: 'fries', price: 300, regular: 7 }]
    s.today.fiveStar = { fries: 3 }
    s.today.regulars = [{ id: 7, name: 'Mia', dish: 'fries', result: 'happy', stars: 5, tip: 200, hearts: 3 }]
    s.today.regularJoined = { id: 8, name: 'Leo', dish: 'soup' }
    s.today.regularStreak = 2
    return s
  }

  type Env = { state: Record<string, unknown> }
  const first = (e: Env): Record<string, unknown> => (e.state.regulars as Record<string, unknown>[])[0]
  const today = (e: Env): Record<string, unknown> => e.state.today as Record<string, unknown>
  const visit = (e: Env): Record<string, unknown> => (today(e).regulars as Record<string, unknown>[])[0]

  it('round-trips mid-service with a regular waiting', () => {
    const s = withRegulars()
    const loaded = roundTrip(s)
    expect(loaded).toEqual(s)
    expect(stateHash(loaded)).toBe(stateHash(s))
  })

  it('loads a restaurant save without any of the fields', () => {
    const s: GameState = { ...createGame(DEFS, 'before'), tier: 'restaurant' }
    expect(roundTrip(s)).not.toHaveProperty('regulars')
  })

  it('rejects each damaged field with its path', () => {
    const s = withRegulars()
    const reject = (edit: (e: Env) => void, path: string) => expectRejected(damaged(s, edit), path)
    reject((e) => (e.state.regulars = 'Mia'), 'state.regulars')
    reject((e) => (e.state.regulars = Array.from({ length: 6 }, (_, i) => ({ id: i + 1, name: 'A', dish: `d${i}`, hearts: 1 }))), 'state.regulars')
    reject((e) => (e.state.regulars = [first(e), { ...first(e), dish: 'soup' }]), 'state.regulars[1].id')
    reject((e) => (e.state.regulars = [first(e), { ...first(e), id: 9 }]), 'state.regulars[1].dish')
    reject((e) => (first(e).id = 0), 'state.regulars[0].id')
    reject((e) => (first(e).name = ''), 'state.regulars[0].name')
    reject((e) => (first(e).dish = ''), 'state.regulars[0].dish')
    reject((e) => (first(e).hearts = 6), 'state.regulars[0].hearts')
    reject((e) => (first(e).hearts = -1), 'state.regulars[0].hearts')
    reject((e) => ((e.state.waiting as Record<string, unknown>[])[0].regular = 'Mia'), 'state.waiting[0].regular')
    reject((e) => (today(e).fiveStar = { fries: 1.5 }), 'state.today.fiveStar.fries')
    reject((e) => (visit(e).result = 'gone'), 'state.today.regulars[0].result')
    reject((e) => (visit(e).stars = 0), 'state.today.regulars[0].stars')
    reject((e) => (visit(e).stars = 6), 'state.today.regulars[0].stars')
    reject((e) => (visit(e).tip = -1), 'state.today.regulars[0].tip')
    reject((e) => (visit(e).hearts = 6), 'state.today.regulars[0].hearts')
    reject((e) => (visit(e).name = 3), 'state.today.regulars[0].name')
    reject((e) => (today(e).regularJoined = { id: 8, name: 'Leo' }), 'state.today.regularJoined.dish')
    reject((e) => (today(e).regularStreak = -1), 'state.today.regularStreak')
  })
})
