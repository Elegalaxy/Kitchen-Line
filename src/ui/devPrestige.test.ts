// Tests for the dev param `?prestige=N`: parsing, the state and meta it builds, and a dev session
// (throwaway: nothing is written to storage).

import { describe, expect, it } from 'vitest'
import { DEFS } from '../content/index.ts'
import { META_KEY } from '../persist/meta.ts'
import { SAVE_KEY } from '../persist/save.ts'
import { emptyMeta } from '../sim/franchise.ts'
import { branchMaxOf, rankUp, ruleSlotsOf, scaledRent } from '../sim/prestige.ts'
import type { StorageLike } from './persistence.ts'
import { applyDevPrestige, createSession, parseDevPrestige } from './session.ts'
import { newGameState } from './store.ts'

const noPage = (): (() => void) => () => undefined

describe('parseDevPrestige', () => {
  it('accepts 0 to the top tier and ignores everything else', () => {
    expect(['0', '1', '2', '3'].map((s) => parseDevPrestige(s, DEFS))).toEqual([0, 1, 2, 3])
    for (const bad of [null, '', '4', '-1', '1.5', 'x', '2a']) expect(parseDevPrestige(bad, DEFS)).toBeNull()
  })
})

describe('applyDevPrestige', () => {
  it('tier 0 changes nothing', () => {
    const state = newGameState(DEFS, null)
    const out = applyDevPrestige(DEFS, state, emptyMeta(), 0)
    expect(out.state).toBe(state)
    expect(out.meta).toEqual(emptyMeta())
  })

  it('tier 2 keeps meta and state consistent and lets the next rank up through', () => {
    const state = newGameState(DEFS, null)
    const out = applyDevPrestige(DEFS, state, emptyMeta(), 2)
    expect(out.state.prestige).toBe(2)
    expect(out.meta.prestige).toBe(2)
    expect(branchMaxOf(out.state, DEFS)).toBe(4)
    expect(ruleSlotsOf(out.meta, DEFS)).toBe(3)
    expect(scaledRent(out.state, DEFS, 1000)).toBe(1500)
    const up = rankUp(out.meta, DEFS)
    expect(up.ok && up.meta.prestige).toBe(3)
    expect(state.prestige).toBeUndefined() // input not mutated
  })

  it('tier 3 has no next tier', () => {
    const out = applyDevPrestige(DEFS, newGameState(DEFS, null), emptyMeta(), 3)
    expect(rankUp(out.meta, DEFS)).toEqual({ ok: false, reason: 'top tier reached' })
  })
})

describe('dev session with a prestige tier', () => {
  it('starts the chain end screen at the tier and writes nothing', () => {
    const data = new Map<string, string>()
    const storage: StorageLike = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) }
    const session = createSession(DEFS, { storage, dev: { layout: 'friesSaladLine', cheat: 'chainwon', prestige: 2 }, attachPage: noPage })
    expect(session.store.getState().prestige).toBe(2)
    expect(session.store.getState().chainWon).toBe(true)
    expect(session.meta.prestige).toBe(2)
    expect(data.has(SAVE_KEY)).toBe(false)
    expect(data.has(META_KEY)).toBe(false)
    expect(session.franchiseOut([], { saveSlot: null, rankUp: true }).ok).toBe(true)
    expect(session.meta.prestige).toBe(3)
    expect(session.store.getState().prestige).toBe(3)
    expect(data.size).toBe(0)
  })
})
