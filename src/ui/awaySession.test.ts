// Away pay in the session (GAME_DESIGN 4): paid on load and on return from a hidden tab, never twice.

import { describe, expect, it } from 'vitest'
import { DEFS } from '../content/index.ts'
import { SAVE_KEY, serializeSave } from '../persist/save.ts'
import { createGame, emptyDayStats } from '../sim/game.ts'
import type { GameState } from '../sim/types.ts'
import { formatAway } from './awayView.ts'
import type { StorageLike } from './persistence.ts'
import { createSession } from './session.ts'

const HOUR = 60 * 60 * 1000
const T0 = Date.parse('2026-12-28T00:00:00.000Z')
const iso = (ms: number): string => new Date(ms).toISOString()

function fakeStorage(state: GameState | null, savedAt = T0): StorageLike {
  const data = new Map<string, string>()
  if (state !== null) data.set(SAVE_KEY, serializeSave(state, iso(savedAt)))
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) }
}

function restaurant(): GameState {
  const s = createGame(DEFS, 'away')
  s.tier = 'restaurant'
  s.lastDay = { ...emptyDayStats(1), sales: 40000 }
  return s
}

function start(storage: StorageLike, clock: { t: number }) {
  const page = { hide: (): void => {}, show: (): void => {} }
  const session = createSession(DEFS, {
    storage,
    dev: null,
    now: () => iso(clock.t),
    attachPage: (saveNow, onReturn) => {
      page.hide = saveNow
      page.show = onReturn
      return () => {}
    },
  })
  return { session, page }
}

describe('away pay in the session', () => {
  it('pays 4 shifts after 9 hours and nothing on an immediate reload', () => {
    const storage = fakeStorage(restaurant())
    const clock = { t: T0 + 9 * HOUR }
    const first = start(storage, clock)
    expect(first.session.awayReport).toMatchObject({ shifts: 4, total: 24000, hasBranches: false })
    expect(first.session.store.getState().money).toBe(restaurant().money + 24000)
    const second = start(storage, clock)
    expect(second.session.awayReport).toBeNull()
    expect(second.session.store.getState().money).toBe(restaurant().money + 24000)
  })

  it('pays nothing at the stall, with a corrupt save or in a dev session', () => {
    const clock = { t: T0 + 9 * HOUR }
    expect(start(fakeStorage({ ...restaurant(), tier: 'stall' }), clock).session.awayReport).toBeNull()
    const corrupt = fakeStorage(null)
    corrupt.setItem(SAVE_KEY, '{nope')
    const bad = start(corrupt, clock).session
    expect(bad.notice).not.toBeNull()
    expect(bad.creditAway(T0)).toBeNull()
    const dev = createSession(DEFS, { storage: fakeStorage(restaurant()), dev: { layout: 'friesLine', cheat: null }, now: () => iso(clock.t) })
    expect(dev.creditAway(T0)).toBeNull()
  })

  it('pays once when a hidden tab comes back', () => {
    const clock = { t: T0 }
    const { session, page } = start(fakeStorage(restaurant()), clock)
    page.hide()
    clock.t = T0 + 4 * HOUR
    page.show()
    expect(session.awayReport).toMatchObject({ shifts: 2, total: 12000 })
    session.clearAway()
    page.show()
    expect(session.awayReport).toBeNull()
    expect(session.store.getState().money).toBe(restaurant().money + 12000)
  })

  it('formats the time away', () => {
    expect(formatAway(45 * 60000)).toBe('45 min')
    expect(formatAway(3 * HOUR + 20 * 60000)).toBe('3 h 20 min')
    expect(formatAway(53 * HOUR)).toBe('2 d 5 h')
  })
})
