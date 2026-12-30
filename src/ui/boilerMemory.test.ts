// The stored boiler counts come back only for the same run, day end and boiler.

import { describe, expect, it } from 'vitest'
import { BOILER_KEY, readBoilerEntry, writeBoilerEntry } from './boilerMemory.ts'
import type { StorageLike } from './persistence.ts'

function memory(): StorageLike {
  const data = new Map<string, string>()
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  }
}

const ref = { seed: 'a', tick: 4800, id: 7 }
const entry = { day: 2, from: 0, out: 30, working: 95, blocked: 0, ticks: 100 }

describe('boiler memory', () => {
  it('returns the entry for the same run, tick and boiler only', () => {
    const s = memory()
    writeBoilerEntry(s, ref, entry)
    expect(readBoilerEntry(s, ref)).toEqual(entry)
    expect(readBoilerEntry(s, { ...ref, seed: 'b' })).toBeNull()
    expect(readBoilerEntry(s, { ...ref, tick: 7200 })).toBeNull()
    expect(readBoilerEntry(s, { ...ref, id: 8 })).toBeNull()
  })

  it('ignores missing storage and unreadable values', () => {
    const s = memory()
    expect(readBoilerEntry(null, ref)).toBeNull()
    expect(readBoilerEntry(s, ref)).toBeNull()
    for (const bad of ['{', '5', JSON.stringify({ ...ref, entry: { day: 'x' } })]) {
      s.setItem(BOILER_KEY, bad)
      expect(readBoilerEntry(s, ref)).toBeNull()
    }
  })
})
