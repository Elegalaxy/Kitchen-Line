import { describe, expect, it } from 'vitest'
import { GOALS_OPEN_KEY, readGoalsOpen, writeGoalsOpen } from './goalsFold.ts'
import type { StorageLike } from './persistence.ts'

function memory(): StorageLike {
  const map = new Map<string, string>()
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
  }
}

function fail(): never {
  throw new Error('blocked')
}

const blocked: StorageLike = { getItem: fail, setItem: fail, removeItem: fail }

describe('goals fold preference', () => {
  it('starts folded', () => {
    expect(readGoalsOpen(memory())).toBe(false)
  })

  it('remembers open and folded', () => {
    const storage = memory()
    writeGoalsOpen(storage, true)
    expect(readGoalsOpen(storage)).toBe(true)
    writeGoalsOpen(storage, false)
    expect(readGoalsOpen(storage)).toBe(false)
  })

  it('treats an unknown stored value as folded', () => {
    const storage = memory()
    storage.setItem(GOALS_OPEN_KEY, 'yes')
    expect(readGoalsOpen(storage)).toBe(false)
  })

  it('stays folded and does not throw without storage', () => {
    for (const storage of [null, blocked]) {
      expect(() => writeGoalsOpen(storage, true)).not.toThrow()
      expect(readGoalsOpen(storage)).toBe(false)
    }
  })
})
