// Tests for the Inspector's throughput figures: counting from real ticks, the reset between
// days and on load, unchanged simulation results, and the rows shown.

import { describe, expect, it } from 'vitest'
import { DEFS } from '../content/index.ts'
import { stateHash } from '../sim/hash.ts'
import { runTicks } from '../sim/tick.ts'
import { createStationStats, stationStatsRows } from './stationStats.ts'
import { createStore, newGameState } from './store.ts'

const noTimers = { now: () => 0, setTimer: () => undefined }
const fries = () => newGameState(DEFS, 'friesLine', 'stats-test')

function idOf(state: ReturnType<typeof fries>, kind: string): number {
  const b = Object.values(state.buildings).find((x) => x.kind === kind)
  if (b === undefined) throw new Error(`no ${kind}`)
  return b.id
}

describe('station stats', () => {
  it('counts output and time, without changing the run', () => {
    const start = fries()
    const store = createStore(DEFS, start, noTimers)
    store.advance(600)
    expect(stateHash(store.getState())).toBe(stateHash(runTicks(start, DEFS, 600)))
    const fryer = store.stationStats(idOf(start, 'fryer'))
    expect(fryer?.ticks).toBe(600)
    expect(fryer?.from).toBe(0)
    expect(fryer?.out).toBeGreaterThan(0)
    expect((fryer?.working ?? 0) + (fryer?.blocked ?? 0)).toBeLessThanOrEqual(600)
    expect(store.stationStats(idOf(start, 'pass'))?.out).toBeGreaterThan(0)
    expect(store.stationStats(idOf(start, 'belt'))).toBeNull()
  })

  it('starts again on a new day, and after a load counts from that moment', () => {
    const start = fries()
    const stats = createStationStats()
    const mid = runTicks(start, DEFS, 100)
    runTicks(mid, DEFS, 50, undefined, stats.observe)
    const id = idOf(start, 'fryer')
    expect(stats.get(id)).toMatchObject({ day: start.day, from: 100, ticks: 50 })
    stats.observe({ ...mid, day: mid.day + 1, dayTick: 1, events: [] })
    expect(stats.get(id)).toMatchObject({ day: start.day + 1, from: 0, ticks: 1 })
    const store = createStore(DEFS, start, noTimers)
    store.advance(10)
    store.replaceState(start, 1)
    expect(store.stationStats(id)).toBeNull()
  })

  it('shows dashes before any tick, shares that add to 100 and an honest note', () => {
    expect(stationStatsRows('fryer', null, 1).rows.map((r) => r.value)).toEqual(['—', '—', '—', '—'])
    const entry = { day: 1, from: 0, out: 3, working: 101, blocked: 99, ticks: 200 }
    expect(stationStatsRows('fryer', entry, 1).rows.map((r) => r.value)).toEqual(['3', '51%', '49%', '0%'])
    const later = stationStatsRows('pass', { ...entry, from: 100 }, 2)
    expect(later.title).toBe('Last service (day 1)')
    expect(later.rows.map((r) => r.label)).toEqual(['Dishes arrived', 'Stocked', 'Empty'])
    expect(later.note).toContain('counted from')
  })
})
