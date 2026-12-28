// Dining room (GAME_DESIGN 6.7): reachability, cosy tables, waiters, tips, waiting places, commands, wages and saves.

import { describe, expect, it } from 'vitest'
import { DEFS } from '../content/index.ts'
import { loadSave, serializeSave } from '../persist/save.ts'
import { applyCommand } from '../sim/commands.ts'
import { endDay } from '../sim/day.ts'
import { diningView, tipFor } from '../sim/dining.ts'
import { profitOf } from '../sim/economy.ts'
import { createGame } from '../sim/game.ts'
import { stateHash } from '../sim/hash.ts'
import { payOverhead } from '../sim/overhead.ts'
import { runTicks } from '../sim/tick.ts'
import type { Command, Customer, DiningPiece, GameState } from '../sim/types.ts'
import { waitingCap } from '../sim/upgrades.ts'
import { diningPanelView } from './diningView.ts'
import { newGameState } from './store.ts'

function restaurant(): GameState {
  const s = createGame(DEFS, 'dining')
  s.tier = 'restaurant'
  s.money = 1_000_000
  return s
}

function run(state: GameState, ...cmds: Command[]): GameState {
  return cmds.reduce((s, cmd) => {
    const out = applyCommand(s, DEFS, cmd)
    expect(out.result.ok, JSON.stringify([cmd, out.result])).toBe(true)
    return out.state
  }, state)
}

const put = (piece: DiningPiece, x: number, y: number): Command => ({ type: 'placeDining', piece, x, y })
const row = (piece: DiningPiece, y: number, xs: number[]): Command[] => xs.map((x) => put(piece, x, y))
const why = (state: GameState, cmd: Command): string | null => {
  const out = applyCommand(state, DEFS, cmd)
  return out.result.ok ? null : out.result.reason
}

const customer = (price: number, critic = false): Customer => ({
  id: 1, arriveTick: 0, prefs: ['fries'], budget: 1000, patience: 400, dish: 'fries', price, ...(critic ? { critic: true as const } : {}),
})

describe('dining room', () => {
  it('a table is blocked when no free tile next to it leads to the door', () => {
    // Tables at (5,0), (4,0) and (5,1): (5,0) touches only those two.
    const s = run(restaurant(), put('table', 5, 0), put('table', 4, 0), put('table', 5, 1), { type: 'setWaiters', count: 1 })
    expect(diningView(s, DEFS).tables.map((t) => t.status)).toEqual(['blocked', 'served', 'served'])
  })

  it('closing the door off blocks every table', () => {
    const s = run(restaurant(), put('plant', 0, 0), put('plant', 1, 1), put('plant', 0, 2), put('table', 3, 0), { type: 'setWaiters', count: 1 })
    expect(diningView(s, DEFS).tables[0].status).toBe('blocked')
  })

  it('serves 4 tables a waiter, cosy ones first, then in placement order', () => {
    const s = run(restaurant(), ...row('table', 0, [0, 1, 2, 3, 4]), put('table', 0, 2), put('plant', 0, 3), { type: 'setWaiters', count: 1 })
    const view = diningView(s, DEFS)
    expect(view.tables.map((t) => [t.x, t.y, t.status, t.cosy])).toEqual([
      [0, 0, 'served', false], [1, 0, 'served', false], [2, 0, 'served', false], [3, 0, 'noWaiter', false], [4, 0, 'noWaiter', false],
      [0, 2, 'served', true],
    ])
    expect([view.served, view.tipPercent, view.extraPlaces]).toEqual([4, 5, 2])
  })

  it('tips happy regulars only, rounded on the menu price', () => {
    const s = run(restaurant(), put('table', 0, 0), put('table', 1, 0), put('table', 2, 0), { type: 'setWaiters', count: 1 })
    expect(tipFor(s, DEFS, customer(450), 4)).toBe(14) // 3% of $4.50 = 13.5
    expect(tipFor(s, DEFS, customer(450), 5)).toBe(14)
    expect(tipFor(s, DEFS, customer(450), 3)).toBe(0)
    expect(tipFor(s, DEFS, customer(450, true), 5)).toBe(0)
    expect(tipFor(restaurant(), DEFS, customer(450), 5)).toBe(0)
  })

  it('adds 1 waiting place per 2 served tables, at most 6', () => {
    const base = waitingCap(restaurant(), DEFS)
    const s = run(restaurant(), ...row('table', 0, [0, 1, 2, 3, 4, 5]), ...row('table', 2, [0, 1, 2, 3, 4, 5]))
    expect(waitingCap(s, DEFS)).toBe(base)
    expect(waitingCap(run(s, { type: 'setWaiters', count: 1 }), DEFS)).toBe(base + 2)
    expect(waitingCap(run(s, { type: 'setWaiters', count: 3 }), DEFS)).toBe(base + 6)
  })

  it('refunds in full and drops the field when empty with no waiters', () => {
    const s = run(restaurant(), put('table', 2, 0), put('plant', 3, 0))
    expect(s.money).toBe(1_000_000 - 8500)
    const empty = run(s, { type: 'removeDining', x: 2, y: 0 }, { type: 'removeDining', x: 3, y: 0 })
    expect([empty.money, 'dining' in empty]).toEqual([1_000_000, false])
    expect('dining' in run(restaurant(), { type: 'setWaiters', count: 2 }, { type: 'setWaiters', count: 0 })).toBe(false)
  })

  it('rejects the wrong phase, the stall, the door, occupied or outside tiles, no money and a bad count', () => {
    const s = run(restaurant(), put('table', 2, 0))
    const cmd = put('table', 3, 0)
    expect(why({ ...s, phase: 'service' }, cmd)).toBe('wrong phase')
    expect(why({ ...s, phase: 'service' }, { type: 'removeDining', x: 2, y: 0 })).toBe('wrong phase')
    expect(why({ ...s, phase: 'service' }, { type: 'setWaiters', count: 1 })).toBe('wrong phase')
    expect(why({ ...s, tier: 'stall' }, cmd)).toBe('locked by tier')
    expect(why({ ...s, tier: 'stall' }, { type: 'setWaiters', count: 1 })).toBe('locked by tier')
    expect(why(s, put('plant', 0, 1))).toBe('keep the door clear')
    expect(why(s, put('plant', 2, 0))).toBe('occupied')
    expect(why(s, put('plant', 6, 0))).toBe('out of bounds')
    expect(why(s, put('plant', 1.5, 0))).toBe('invalid command')
    expect(why({ ...s, money: 100 }, cmd)).toBe('cannot afford')
    expect(why(s, { type: 'removeDining', x: 4, y: 0 })).toBe('nothing there')
    expect(why(s, { type: 'setWaiters', count: 4 })).toBe('invalid command')
  })

  it('pays wages after rent down to zero cash and counts them in profit', () => {
    for (const [money, rent, wages] of [[100000, 2000, 4500], [3000, 2000, 1000], [0, 0, 0]] as const) {
      const s = { ...run(restaurant(), { type: 'setWaiters', count: 3 }), money }
      s.today = { ...s.today }
      payOverhead(s, DEFS)
      expect([s.money, s.today.rent, s.today.wages]).toEqual([money - rent - wages, rent, wages])
    }
    const day = { ...run(restaurant(), { type: 'setWaiters', count: 1 }), phase: 'service' as const }
    endDay(day, DEFS)
    expect(profitOf(day.lastDay!)).toBe(-3500)
  })

  it('records tips in a played day, and changes nothing without a dining room', () => {
    const start = newGameState(DEFS, 'friesLine')
    const plain: GameState = { ...structuredClone(start), tier: 'restaurant' }
    const without = runTicks(plain, { ...DEFS, dining: undefined }, 2400)
    const same = runTicks(plain, DEFS, 2400)
    expect(stateHash(same)).toBe(stateHash(without))
    expect(same.lastDay?.tips).toBeUndefined()
    const furnished: GameState = { ...structuredClone(plain), dining: { pieces: [{ piece: 'table', x: 2, y: 0 }, { piece: 'plant', x: 3, y: 0 }, { piece: 'table', x: 2, y: 2 }], waiters: 1 } }
    const day = runTicks(furnished, DEFS, 2400).lastDay!
    expect(day.tips).toBeGreaterThan(0)
    expect(day.wages).toBe(1500)
    expect(day.sales).toBeGreaterThan(day.tips!)
  })

  it('round-trips in a save and refuses damaged values', () => {
    const s = run(restaurant(), put('table', 2, 0), put('plant', 3, 0), { type: 'setWaiters', count: 2 })
    s.today = { ...s.today, tips: 12, wages: 3000 }
    const loaded = loadSave(serializeSave(s, 'x'))
    expect(loaded.ok && loaded.state.dining).toEqual(s.dining)
    const damaged: ((d: GameState) => void)[] = [
      (d) => { d.dining!.pieces[0].x = 6 },
      (d) => { d.dining!.pieces[0].x = 0; d.dining!.pieces[0].y = 1 },
      (d) => { d.dining!.pieces[1].x = 2 },
      (d) => { d.dining!.pieces[0].piece = 'sofa' as DiningPiece },
      (d) => { d.dining!.waiters = 4 },
      (d) => { d.dining!.waiters = 0.5 },
      (d) => { d.today.tips = -1 },
      (d) => { d.today.wages = -1 },
    ]
    for (const damage of damaged) {
      const copy = structuredClone(s)
      damage(copy)
      expect(loadSave(serializeSave(copy, 'x')).ok).toBe(false)
    }
  })

  it('labels every table state for the panel and locks outside the build phase', () => {
    const s = run(restaurant(), put('table', 5, 0), put('table', 4, 0), put('table', 5, 1), put('plant', 3, 0))
    const view = diningPanelView(s, DEFS)!
    expect(view.tiles.filter((t) => t.kind === 'table').map((t) => t.text).sort()).toEqual(['blocked', 'no waiter', 'no waiter'])
    const staffed = diningPanelView(run(s, { type: 'setWaiters', count: 1 }), DEFS)!
    expect(staffed.tiles.filter((t) => t.kind === 'table').map((t) => t.text).sort()).toEqual(['blocked', 'cosy', 'served'])
    expect([staffed.tables, staffed.tip, staffed.wages, staffed.readOnly]).toEqual(['2 / 3', '3%', '$15.00 / night', null])
    expect(diningPanelView({ ...s, phase: 'service' }, DEFS)!.readOnly).not.toBeNull()
    expect(diningPanelView({ ...s, tier: 'stall' }, DEFS)).toBeNull()
  })
})
