// Tests for the day history: recorded at day end, capped, not hashed, saved, loaded from old
// saves without it, and drawn with profit above and loss below the zero line.

import { describe, expect, it } from 'vitest'
import { DEFS } from '../content/index.ts'
import { loadSave, serializeSave } from '../persist/save.ts'
import { DAY_TICKS, HISTORY_DAYS } from '../sim/constants.ts'
import { stateHash } from '../sim/hash.ts'
import { runTicks } from '../sim/tick.ts'
import { CHART_HEIGHT, historyBars, historySummary } from './historyView.ts'
import { newGameState } from './store.ts'

const rec = (day: number, profit: number) => ({ day, profit, served: 1, customers: 2, reputation: 3.5 })
const oneDay = () => runTicks(newGameState(DEFS, 'friesLine', 'history-test'), DEFS, DAY_TICKS)

describe('day history', () => {
  it('records the finished day and is left out of the hash', () => {
    const state = oneDay()
    expect(state.history).toEqual([
      {
        day: state.today.day,
        profit: state.totals.profit,
        served: state.today.served,
        customers: state.today.customers,
        reputation: expect.any(Number),
      },
    ])
    const without = structuredClone(state)
    delete without.history
    expect(stateHash(state)).toBe(stateHash(without))
  })

  it(`keeps the last ${HISTORY_DAYS} days`, () => {
    const start = newGameState(DEFS, 'friesLine', 'history-cap')
    start.history = Array.from({ length: HISTORY_DAYS }, (_, i) => rec(i + 1, 100))
    start.day = start.today.day = HISTORY_DAYS + 1
    const end = runTicks(start, DEFS, DAY_TICKS)
    expect(end.history).toHaveLength(HISTORY_DAYS)
    expect(end.history?.[0]?.day).toBe(2)
    expect(end.history?.[HISTORY_DAYS - 1]?.day).toBe(HISTORY_DAYS + 1)
  })

  it('survives a save round trip, loads without it, and rejects a bad entry', () => {
    const state = oneDay()
    const loaded = loadSave(serializeSave(state, '2026-12-28T00:00:00.000Z'))
    expect(loaded.ok && loaded.state.history).toEqual(state.history)
    const old = structuredClone(state)
    delete old.history
    const oldLoaded = loadSave(serializeSave(old, '2026-12-28T00:00:00.000Z'))
    expect(oldLoaded.ok && oldLoaded.state.history).toBeUndefined()
    const bad = structuredClone(state)
    bad.history = [{ ...rec(1, 1.5) }]
    expect(loadSave(serializeSave(bad, '2026-12-28T00:00:00.000Z')).ok).toBe(false)
  })

  it('draws profit above and loss below the zero line, inside the box', () => {
    const { bars, zeroY } = historyBars([rec(1, 500), rec(2, -500), rec(3, 0)])
    expect(bars[0]!.y + bars[0]!.height).toBeCloseTo(zeroY)
    expect(bars[1]).toMatchObject({ y: zeroY, loss: true })
    for (const b of bars) expect(b.y >= 0 && b.y + b.height <= CHART_HEIGHT).toBe(true)
    expect(historyBars([]).bars).toEqual([])
    expect(historySummary([])).toBeNull()
    expect(historySummary([rec(1, 500), rec(2, -500)])).toMatchObject({ change: -1000, average: 0, best: { day: 1 } })
  })
})
