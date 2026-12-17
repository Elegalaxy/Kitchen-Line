// Tests for prestige tiers (GAME_DESIGN 8.2, Prestige tiers): rank-up refusals and effect, the scaled branch rent,
// the 4th branch from tier 2, three rule slots from tier 1, the prestige bonus in the franchise points, and that a
// meta without a tier gives the same run as before (same stateHash).

import { describe, expect, it } from 'vitest'
import { branchMaxOf, choosePlayTier, patienceDeltaOf, playTierOf, ruleSlotsOf, prestigeOf, rankUp, rentPercentOf, scaledRent, tierDef } from './prestige.ts'
import { chainReady, DEFS as BASE, must } from './chainKit.ts'
import { applyCommand } from './commands.ts'
import { BRANCH_MAX, RULE_SLOTS } from './constants.ts'
import { activeRulesOf, chooseRules, createRun, emptyMeta, franchisePoints, recordFranchise } from './franchise.ts'
import { createGame } from './game.ts'
import { stateHash } from './hash.ts'
import { rentOf } from './nights.ts'
import type { Defs, GameState, MetaState, RunRecord } from './types.ts'

const DEFS: Defs = {
  ...BASE,
  perks: [
    { id: 'coldRoom', name: 'Cold', emoji: '', costs: [1], effect: { rule: 'coldRoom' } },
    { id: 'nightShelf', name: 'Night', emoji: '', costs: [1], effect: { rule: 'nightShelf' } },
    { id: 'supplier', name: 'Supplier', emoji: '', costs: [1], effect: { rule: 'supplier' } },
  ],
  prestige: [
    { tier: 1, name: 'Bronze', cost: 40, rentPercent: 125, pointsPercent: 125, ruleSlots: 3, branchMax: 3 },
    { tier: 2, name: 'Silver', cost: 60, rentPercent: 150, pointsPercent: 150, ruleSlots: 3, branchMax: 4 },
    { tier: 3, name: 'Gold', cost: 80, rentPercent: 175, pointsPercent: 175, ruleSlots: 3, branchMax: 4, patienceDelta: -20 },
  ],
}

const run = (n: number, prestige?: number): RunRecord => ({
  run: n,
  seed: `s${n}`,
  days: 20,
  profit: 0,
  chainProfit: 0,
  points: 30,
  ...(prestige === undefined ? {} : { prestige }),
})

function meta(over: Partial<MetaState> = {}): MetaState {
  return { ...emptyMeta(), ...over }
}

describe('tier helpers', () => {
  it('patience changes only at Gold (absent delta = 0)', () => {
    expect([0, 1, 2, 3].map((t) => patienceDeltaOf({ prestige: t }, DEFS))).toEqual([0, 0, 0, -20])
    expect(patienceDeltaOf({}, DEFS)).toBe(0)
  })
  it('tier 0 is the base game', () => {
    expect(prestigeOf({})).toBe(0)
    expect(tierDef(DEFS, 0)).toBeUndefined()
    expect(rentPercentOf({}, DEFS)).toBe(100)
    expect(scaledRent({}, DEFS, 1234)).toBe(1234)
    expect(branchMaxOf({}, DEFS)).toBe(BRANCH_MAX)
    expect(ruleSlotsOf({}, DEFS)).toBe(RULE_SLOTS)
  })
  it('a tier changes rent, branch limit and rule slots; rent is rounded integer cents', () => {
    expect(scaledRent({ prestige: 1 }, DEFS, 1001)).toBe(1251)
    expect(scaledRent({ prestige: 2 }, DEFS, 1001)).toBe(1502)
    expect(branchMaxOf({ prestige: 1 }, DEFS)).toBe(3)
    expect(branchMaxOf({ prestige: 2 }, DEFS)).toBe(4)
    expect(ruleSlotsOf({ prestige: 1 }, DEFS)).toBe(3)
  })
  it('an unknown tier is read as tier 0', () => {
    expect(rentPercentOf({ prestige: 9 }, DEFS)).toBe(100)
  })
})

describe('rankUp', () => {
  it('is refused at the top tier', () => {
    const r = rankUp(meta({ prestige: 3, points: 999, history: [run(1, 3)] }), DEFS)
    expect(r).toEqual({ ok: false, reason: 'top tier reached' })
  })
  it('is refused without enough points, naming the cost', () => {
    const r = rankUp(meta({ points: 39, history: [run(1)] }), DEFS)
    expect(r).toEqual({ ok: false, reason: 'needs 40 points' })
  })
  it('needs a franchised run at the current tier first', () => {
    expect(rankUp(meta({ points: 99 }), DEFS)).toEqual({ ok: false, reason: 'finish a chain at tier 0 first' })
    const m = meta({ prestige: 1, points: 99, history: [run(1)] })
    expect(rankUp(m, DEFS)).toEqual({ ok: false, reason: 'finish a chain at tier 1 first' })
    expect(rankUp({ ...m, history: [run(1), run(2, 1)] }, DEFS).ok).toBe(true)
  })
  it('spends the points and sets the tier without touching the rest', () => {
    const m = meta({ points: 50, history: [run(1)], runsCompleted: 1 })
    const r = rankUp(m, DEFS)
    if (!r.ok) throw new Error(r.reason)
    expect(r.meta.prestige).toBe(1)
    expect(r.meta.points).toBe(10)
    expect(r.meta.history).toEqual(m.history)
    expect(m.prestige).toBeUndefined()
  })
})

describe('branch rent and limit', () => {
  it('rent is scaled by the tier in the night and the open check', () => {
    const s = must(chainReady(), { type: 'openBranch' })
    const branch = s.branches?.[0]
    if (branch === undefined) throw new Error('no branch')
    const base = DEFS.branchAreas?.find((x) => x.id === branch.areaId)?.rent ?? -1
    expect(base).toBeGreaterThan(0)
    expect(rentOf(branch, DEFS)).toBe(base)
    expect(rentOf(branch, DEFS, s)).toBe(base)
    expect(rentOf(branch, DEFS, { prestige: 2 })).toBe(Math.round(base * 1.5))
    // A site whose rent is just under the test day profit makes money at tier 0 and loses it at tier 2.
    const probe = must(chainReady(), { type: 'openBranch' }).branches?.[0]
    if (probe === undefined) throw new Error('no branch')
    const rent = Math.floor(probe.expected.profit / 1.4)
    const tuned: Defs = { ...DEFS, branchAreas: DEFS.branchAreas?.map((x) => ({ ...x, rent })) }
    const ok = applyCommand(chainReady(), tuned, { type: 'openBranch' })
    expect(ok.result.ok).toBe(true)
    const t = chainReady()
    t.prestige = 2
    const out = applyCommand(t, tuned, { type: 'openBranch' })
    expect(out.result.ok ? null : out.result.reason).toBe('branch would lose money')
  })
  it('the 4th branch opens at tier 2 but not at tier 1', () => {
    for (const [tier, ok] of [[1, false], [2, true]] as const) {
      let s = chainReady()
      s.prestige = tier
      s.money = 100_000_000
      for (let i = 0; i < 3; i += 1) s = must(s, { type: 'openBranch' })
      const out = applyCommand(s, DEFS, { type: 'openBranch' })
      expect(out.result.ok, `tier ${tier}`).toBe(ok)
      if (!out.result.ok) expect(out.result.reason).toBe('branch limit')
    }
  })
})

describe('house rule slots', () => {
  const owned = meta({ perks: { coldRoom: 1, nightShelf: 1, supplier: 1 } })
  it('are 2 at tier 0 and 3 at tier 1', () => {
    expect(activeRulesOf(owned, DEFS)).toEqual(['coldRoom', 'nightShelf'])
    expect(activeRulesOf({ ...owned, prestige: 1 }, DEFS)).toEqual(['coldRoom', 'nightShelf', 'supplier'])
    expect(chooseRules(owned, DEFS, ['coldRoom', 'nightShelf', 'supplier']).ok).toBe(false)
    expect(chooseRules({ ...owned, prestige: 1 }, DEFS, ['coldRoom', 'nightShelf', 'supplier']).ok).toBe(true)
  })
  it('a tier 1 run carries all three rules and the tier', () => {
    const s = createRun(DEFS, 'kitchen-line', { ...owned, prestige: 1 })
    expect(Object.keys(s.rules ?? {})).toHaveLength(3)
    expect(s.prestige).toBe(1)
  })
})

describe('franchise points and history', () => {
  function finished(prestige?: number): GameState {
    const s = createGame(DEFS, 'kitchen-line')
    s.chainWon = true
    s.won = true
    s.phase = 'build'
    s.totals = { served: 0, profit: 5_000_000, days: 30 }
    if (prestige !== undefined) s.prestige = prestige
    return s
  }
  it('has no prestige part at tier 0 or without defs', () => {
    const s = finished()
    expect(franchisePoints(s, DEFS).parts.map((p) => p.id)).not.toContain('prestige')
    expect(franchisePoints(finished(1)).parts.map((p) => p.id)).not.toContain('prestige')
  })
  it('adds the floor of base x (percent - 100) / 100 as a fifth part', () => {
    const base = franchisePoints(finished(), DEFS).total
    for (const [tier, pct] of [[1, 25], [2, 50], [3, 75]] as const) {
      const fp = franchisePoints(finished(tier), DEFS)
      const bonus = Math.floor((base * pct) / 100)
      expect(fp.parts.find((p) => p.id === 'prestige')).toEqual({ id: 'prestige', label: 'Prestige bonus', points: bonus })
      expect(fp.total).toBe(base + bonus)
    }
  })
  it('recordFranchise stores the tier in the history only above 0 and books the bonus', () => {
    const a = recordFranchise(emptyMeta(), finished(), DEFS)
    const b = recordFranchise(emptyMeta(), finished(1), DEFS)
    if (!a.ok || !b.ok) throw new Error('refused')
    expect('prestige' in a.meta.history[0]).toBe(false)
    expect(b.meta.history[0].prestige).toBe(1)
    expect(b.meta.points).toBeGreaterThan(a.meta.points)
  })
})

describe('createRun', () => {
  it('a meta without a tier gives exactly the run it gave before', () => {
    const plain = createRun(DEFS, 'kitchen-line', meta({ runsCompleted: 1 }))
    expect('prestige' in plain).toBe(false)
    expect(stateHash(plain)).toBe(stateHash(createRun({ ...DEFS, prestige: undefined }, 'kitchen-line', meta({ runsCompleted: 1 }))))
    const ranked = createRun(DEFS, 'kitchen-line', meta({ runsCompleted: 1, prestige: 1 }))
    expect(ranked.prestige).toBe(1)
    expect(stateHash(ranked)).not.toBe(stateHash(plain))
  })
})

describe('play tier (GAME_DESIGN 8.2, Play tier)', () => {
  const owned = { coldRoom: 1, nightShelf: 1, supplier: 1 }
  const reached3 = (over: Partial<MetaState> = {}): MetaState =>
    meta({ prestige: 3, runsCompleted: 3, perks: owned, history: [run(1), run(2, 1), run(3, 3)], ...over })

  it('is the tier reached unless chosen lower; a stored value above it is clamped', () => {
    expect(playTierOf(meta())).toBe(0)
    expect(playTierOf(reached3())).toBe(3)
    expect(playTierOf(reached3({ playTier: 1 }))).toBe(1)
    expect(playTierOf(reached3({ playTier: 0 }))).toBe(0)
    expect(playTierOf(reached3({ prestige: 1, playTier: 3 }))).toBe(1)
  })

  it('choosePlayTier refuses a tier not reached; choosing the tier reached clears the field', () => {
    expect(choosePlayTier(reached3(), 4)).toEqual({ ok: false, reason: 'tier not reached' })
    expect(choosePlayTier(reached3(), -1)).toEqual({ ok: false, reason: 'tier not reached' })
    expect(choosePlayTier(reached3(), 1.5)).toEqual({ ok: false, reason: 'tier not reached' })
    const low = choosePlayTier(reached3(), 1)
    if (!low.ok) throw new Error(low.reason)
    expect(low.meta.playTier).toBe(1)
    const top = choosePlayTier(low.meta, 3)
    if (!top.ok) throw new Error(top.reason)
    expect('playTier' in top.meta).toBe(false)
    expect(choosePlayTier(meta(), 0).ok).toBe(true)
  })

  it('ranking up clears the choice (the new tier is the default)', () => {
    const m = reached3({ prestige: 1, playTier: 0, points: 99, history: [run(1), run(2, 1)] })
    const r = rankUp(m, DEFS)
    if (!r.ok) throw new Error(r.reason)
    expect(r.meta.prestige).toBe(2)
    expect('playTier' in r.meta).toBe(false)
    expect(playTierOf(r.meta)).toBe(2)
  })

  it('a run is played at the chosen tier: lower rent, no tier field at 0, the Gold patience change only at Gold', () => {
    const at = (playTier?: number) => createRun(DEFS, 'kitchen-line', reached3(playTier === undefined ? {} : { playTier }))
    expect(at().prestige).toBe(3)
    expect(at(1).prestige).toBe(1)
    expect(scaledRent(at(1), DEFS, 1000)).toBe(1250)
    expect(scaledRent(at(), DEFS, 1000)).toBe(1750)
    expect(patienceDeltaOf(at(1), DEFS)).toBe(0)
    expect(patienceDeltaOf(at(), DEFS)).toBe(-20)
    const plain = at(0)
    expect('prestige' in plain).toBe(false)
    expect(branchMaxOf(plain, DEFS)).toBe(BRANCH_MAX)
    const base = createRun(DEFS, 'kitchen-line', meta({ runsCompleted: 3, perks: owned }))
    expect(plain.rules).toEqual(base.rules)
  })

  it('the rule slots follow the played tier: 2 at tier 0, 3 from Bronze', () => {
    const m0 = reached3({ playTier: 0 })
    expect(activeRulesOf(m0, DEFS)).toEqual(['coldRoom', 'nightShelf'])
    expect(chooseRules(m0, DEFS, ['coldRoom', 'nightShelf', 'supplier'])).toEqual({ ok: false, reason: 'only 2 rules can be on' })
    expect(Object.keys(createRun(DEFS, 'kitchen-line', m0).rules ?? {})).toHaveLength(2)
    const m1 = reached3({ playTier: 1 })
    expect(activeRulesOf(m1, DEFS)).toHaveLength(3)
    expect(chooseRules(m1, DEFS, ['coldRoom', 'nightShelf', 'supplier']).ok).toBe(true)
  })

  it('a run below the reached tier does not satisfy rankUp; a run at it does', () => {
    const m = meta({ prestige: 2, points: 99, runsCompleted: 2, history: [run(1), run(2, 1)] })
    expect(rankUp(m, DEFS)).toEqual({ ok: false, reason: 'finish a chain at tier 2 first' })
    expect(rankUp({ ...m, history: [...m.history, run(3, 0)] }, DEFS)).toEqual({ ok: false, reason: 'finish a chain at tier 2 first' })
    expect(rankUp({ ...m, history: [...m.history, run(3, 2)] }, DEFS).ok).toBe(true)
  })

  it('a below-tier run earns a smaller franchise points bonus and is booked at the played tier', () => {
    const fin = (prestige: number): GameState => {
      const s = createGame(DEFS, 'kitchen-line')
      s.chainWon = true
      s.phase = 'build'
      s.totals = { served: 0, profit: 5_000_000, days: 30 }
      if (prestige > 0) s.prestige = prestige
      return s
    }
    const high = franchisePoints(fin(3), DEFS).total
    const low = franchisePoints(fin(1), DEFS).total
    expect(low).toBeLessThan(high)
    const booked = recordFranchise(reached3({ playTier: 1 }), fin(1), DEFS)
    if (!booked.ok) throw new Error(booked.reason)
    expect(booked.meta.history[booked.meta.history.length - 1].prestige).toBe(1)
    expect(booked.meta.prestige).toBe(3)
    expect(booked.meta.history.some((h, i) => i >= 3 && (h.prestige ?? 0) >= 3)).toBe(false)
  })
})
