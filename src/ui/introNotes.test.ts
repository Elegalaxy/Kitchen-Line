// The introduction notes: when each shows, that dismissal is remembered, and that numbers are the rules'.

import { describe, expect, it } from 'vitest'
import { DEFS } from '../content/index.ts'
import { createGame } from '../sim/game.ts'
import type { GameState } from '../sim/types.ts'
import { introNote, readSeenIntros, writeSeenIntros } from './introNotes.ts'
import type { StorageLike } from './persistence.ts'

const restaurant = (extra: Partial<GameState> = {}): GameState => ({ ...createGame(DEFS, 'intro'), tier: 'restaurant', ...extra })

describe('introNote', () => {
  it('shows nothing at the stall or outside the build phase', () => {
    expect(introNote(createGame(DEFS, 'intro'), DEFS, [])).toBeNull()
    expect(introNote(restaurant({ phase: 'service' }), DEFS, [])).toBeNull()
  })
  it('introduces the restaurant first, then the chain once the end screen is seen', () => {
    expect(introNote(restaurant({ won: true }), DEFS, [])?.id).toBe('restaurant')
    expect(introNote(restaurant(), DEFS, ['restaurant'])).toBeNull()
    expect(introNote(restaurant({ won: true }), DEFS, ['restaurant'])?.id).toBe('chain')
    expect(introNote(restaurant({ won: true }), DEFS, ['restaurant', 'chain'])).toBeNull()
  })
  it('takes its numbers from the rules', () => {
    const text = introNote(restaurant(), DEFS, [])!.rows.map((r) => r.text).join(' ')
    expect(text).toContain('$20.00 each night')
    expect(text).toContain('15%')
  })
  it('remembers dismissed notes and ignores junk', () => {
    const data = new Map<string, string>()
    const storage: StorageLike = {
      getItem: (k) => data.get(k) ?? null,
      setItem: (k, v) => void data.set(k, v),
      removeItem: (k) => void data.delete(k),
    }
    writeSeenIntros(storage, ['restaurant'])
    expect(readSeenIntros(storage)).toEqual(['restaurant'])
    data.set('kitchen-line.intro.v1', 'nope,chain')
    expect(readSeenIntros(storage)).toEqual(['chain'])
    expect(readSeenIntros(null)).toEqual([])
  })
})
