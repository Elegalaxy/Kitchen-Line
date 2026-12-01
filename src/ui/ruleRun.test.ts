// House rules from the meta into a run (GAME_DESIGN 8.2), with the real content: which rules are on,
// `createRun` (an empty meta or only starting perks changes nothing), the meta and save round trips, undo,
// and the branch test day under the flagship's rules.

import { describe, expect, it } from 'vitest'
import { DEFS } from '../content/index.ts'
import { loadMeta, serializeMeta } from '../persist/meta.ts'
import { loadSave, serializeSave } from '../persist/save.ts'
import { blueprintOf } from '../sim/blueprint.ts'
import { branchDayResult, testBranch } from '../sim/branches.ts'
import { applyCommand } from '../sim/commands.ts'
import { activeRulesOf, chooseRules, createRun, emptyMeta } from '../sim/franchise.ts'
import { createGame } from '../sim/game.ts'
import { stateHash } from '../sim/hash.ts'
import type { MetaState } from '../sim/types.ts'
import { sanitizeMeta } from './metaPersistence.ts'
import { createStore } from './store.ts'

const meta = (over: Partial<MetaState> = {}): MetaState => ({ ...emptyMeta(), ...over })
const NOW = '2026-12-01T00:00:00.000Z'

/** Starting perks only, as bought before house rules existed. */
const STARTING = meta({ runsCompleted: 1, recipeBook: ['fries', 'salad'], perks: { seedMoney: 2, goodName: 1, biggerStall: 1 } })
const OWNS_THREE = meta({ runsCompleted: 1, perks: { pressPass: 1, coldRoom: 2, supplier: 1 } })

describe('activeRulesOf', () => {
  it('defaults to the first two owned rules in defs order', () => {
    expect(activeRulesOf(emptyMeta(), DEFS)).toEqual([])
    expect(activeRulesOf(STARTING, DEFS)).toEqual([])
    expect(activeRulesOf(OWNS_THREE, DEFS)).toEqual(['coldRoom', 'supplier'])
  })
  it('follows the stored choice, without unowned, unknown, starting or doubled ids and at most two', () => {
    expect(activeRulesOf({ ...OWNS_THREE, activeRules: ['pressPass'] }, DEFS)).toEqual(['pressPass'])
    expect(activeRulesOf({ ...OWNS_THREE, activeRules: [] }, DEFS)).toEqual([])
    const messy = { ...OWNS_THREE, activeRules: ['nightShelf', 'ghost', 'pressPass', 'pressPass', 'supplier', 'coldRoom'] }
    expect(activeRulesOf(messy, DEFS)).toEqual(['pressPass', 'supplier'])
  })
})

describe('chooseRules', () => {
  it('stores an owned choice of up to two, and clears it for the default', () => {
    const r = chooseRules(OWNS_THREE, DEFS, ['pressPass', 'coldRoom'])
    expect(r.ok && r.meta.activeRules).toEqual(['pressPass', 'coldRoom'])
    const cleared = chooseRules({ ...OWNS_THREE, activeRules: ['pressPass'] }, DEFS, undefined)
    expect(cleared.ok && 'activeRules' in cleared.meta).toBe(false)
    expect(OWNS_THREE.activeRules).toBeUndefined()
  })
  it('refuses three rules, unowned, unknown, starting and doubled ids', () => {
    for (const ids of [['pressPass', 'coldRoom', 'supplier'], ['nightShelf'], ['ghost'], ['seedMoney'], ['coldRoom', 'coldRoom']]) {
      expect(chooseRules(OWNS_THREE, DEFS, ids).ok, ids.join()).toBe(false)
    }
  })
})

describe('createRun with house rules', () => {
  it('an empty meta is exactly createGame, without a rules field', () => {
    const s = createRun(DEFS, 'k')
    expect('rules' in s).toBe(false)
    expect(stateHash(s)).toBe(stateHash(createGame(DEFS, 'k')))
  })
  it('only starting perks give the same run as before house rules (hash pinned on 6954a01)', () => {
    const s = createRun(DEFS, undefined, STARTING)
    expect('rules' in s).toBe(false)
    expect(stateHash(s)).toBe('7323159c9d121f32')
    // Owned rules switched off leave it unchanged too.
    expect(stateHash(createRun(DEFS, undefined, { ...STARTING, perks: { ...STARTING.perks, supplier: 1 }, activeRules: [] }))).toBe(stateHash(s))
  })
  it('writes the active rules with their level', () => {
    expect(createRun(DEFS, undefined, OWNS_THREE).rules).toEqual({ coldRoom: 2, supplier: 1 })
    expect(createRun(DEFS, undefined, { ...OWNS_THREE, activeRules: ['pressPass'] }).rules).toEqual({ pressPass: 1 })
    expect(createRun(DEFS, undefined, meta({ perks: { coldRoom: 9 } })).rules).toEqual({ coldRoom: 2 })
  })
})

describe('saves', () => {
  it('a run with rules round-trips and a save without them still loads', () => {
    const s = createRun(DEFS, undefined, OWNS_THREE)
    const back = loadSave(serializeSave(s, NOW))
    expect(back.ok && back.state.rules).toEqual({ coldRoom: 2, supplier: 1 })
    expect(back.ok && stateHash(back.state)).toBe(stateHash(s))
    const old = loadSave(serializeSave(createGame(DEFS, 'k'), NOW))
    expect(old.ok && 'rules' in old.state).toBe(false)
  })
  it('rejects damaged rules', () => {
    const raw = (rules: string): string =>
      serializeSave(createRun(DEFS, undefined, OWNS_THREE), NOW).replace('"rules":{"coldRoom":2,"supplier":1}', `"rules":${rules}`)
    const many = JSON.stringify(Object.fromEntries(Array.from({ length: 17 }, (_, i) => [`r${i}`, 1])))
    for (const bad of ['[]', 'null', '"coldRoom"', '{"coldRoom":0}', '{"coldRoom":100}', '{"coldRoom":1.5}', '{"__proto__":1}', many]) {
      const r = loadSave(raw(bad))
      expect(r.ok, bad).toBe(false)
      if (!r.ok) expect(r.reason).toContain('state.rules')
    }
    expect(loadSave(raw('{"future":99}')).ok).toBe(true)
  })
})

describe('meta saves', () => {
  it('round-trips the rule choice and loads an older meta without it', () => {
    const m = { ...OWNS_THREE, activeRules: ['pressPass'] }
    expect(loadMeta(serializeMeta(m, NOW))).toEqual({ ok: true, meta: m })
    expect(loadMeta(serializeMeta(OWNS_THREE, NOW))).toEqual({ ok: true, meta: OWNS_THREE })
  })
  it('rejects a rule choice that is not a list of short strings', () => {
    for (const bad of ['supplier', [1], [''], new Array<string>(17).fill('supplier'), null]) {
      const raw = JSON.stringify({ version: 1, savedAt: NOW, meta: { ...OWNS_THREE, activeRules: bad } })
      expect(loadMeta(raw).ok, JSON.stringify(bad)).toBe(false)
    }
  })
  it('sanitizeMeta drops unknown rule ids and adds no choice of its own', () => {
    expect(sanitizeMeta({ ...OWNS_THREE, activeRules: ['ghost', 'supplier'] }, DEFS).activeRules).toEqual(['supplier'])
    expect('activeRules' in sanitizeMeta(OWNS_THREE, DEFS)).toBe(false)
  })
})

describe('rules are fixed for the run', () => {
  it('building and undo keep them', () => {
    const store = createStore(DEFS, createRun(DEFS, undefined, OWNS_THREE), { now: () => 0, setTimer: () => undefined })
    expect(store.dispatch({ type: 'place', kind: 'bin', x: 3, y: 4, dir: 0 }).ok).toBe(true)
    expect(store.getState().rules).toEqual({ coldRoom: 2, supplier: 1 })
    expect(store.undo().ok).toBe(true)
    expect(store.getState().rules).toEqual({ coldRoom: 2, supplier: 1 })
    const opened = applyCommand(store.getState(), DEFS, { type: 'openService' })
    expect(opened.state.rules).toEqual({ coldRoom: 2, supplier: 1 })
  })
})

describe('branch test day', () => {
  const area = DEFS.branchAreas?.[0]
  if (area === undefined) throw new Error('no area')
  const flagship = () => {
    const s = createGame(DEFS, 'branch-rules')
    let out = s
    for (const [kind, x] of [['belt', 1], ['chopper', 2], ['belt', 3], ['fryer', 4], ['belt', 5], ['belt', 6]] as const) {
      const r = applyCommand({ ...out, money: 1_000_000 }, DEFS, { type: 'place', kind, x, y: 2, dir: 1 })
      if (!r.result.ok) throw new Error(r.result.reason)
      out = r.state
    }
    return out
  }

  it('runs under the flagship rules and is unchanged without them', () => {
    const s = flagship()
    const bp = blueprintOf(s, DEFS)
    const plain = testBranch(s, DEFS, bp, area, 1)
    expect(plain.sales).toBeGreaterThan(0)
    expect(plain).toEqual(branchDayResult(bp, area, { seed: `${s.seed}|branch|1`, day: s.day, ratings: s.ratings }, DEFS))
    const cheap = testBranch({ ...s, rules: { supplier: 1 } }, DEFS, bp, area, 1)
    expect(cheap.sales).toBe(plain.sales)
    expect(cheap.profit).toBeGreaterThan(plain.profit)
  })
})
