// Tests for the harness franchise policy and the --meta journey (GAME_DESIGN 8.2).

import { describe, expect, it } from 'vitest'
import { DEFS } from '../content/index.ts'
import { activeRulesOf, emptyMeta } from '../sim/franchise.ts'
import { blueprintOf } from '../sim/blueprint.ts'
import { createGame } from '../sim/game.ts'
import { prestigeOf, rankUp } from '../sim/prestige.ts'
import type { DayLog } from './player.ts'
import { formatMetaLibrary, formatMetaMedians, formatMetaPoints, formatMetaPrestige, bestPair, cheapestPair, compareFinish, countRules, formatRuleCompare, needRules, ruleNeeds, spendByNeed, formatSpendCompare, grantRules, KIT_SPEND_ORDER, runMetaSeed, startTierMeta, runRuleCompare, runSpendCompare, SPEND_ORDER, spendPoints, spendPolicies, spendWithRules } from './franchise.ts'

describe('spendPoints', () => {
  it('buys by priority order (seed money, good name, bigger stall), skips what it cannot afford, and leaves the rest', () => {
    const r = spendPoints({ ...emptyMeta(), points: 11 }, DEFS)
    expect(r.bought).toEqual(['seedMoney', 'goodName'])
    expect(r.meta.points).toBe(0)
    expect(spendPoints({ ...emptyMeta(), points: 32 }, DEFS).bought).toEqual(['seedMoney', 'seedMoney', 'seedMoney', 'goodName'])
    expect(r.meta.perks).toEqual({ goodName: 1, seedMoney: 1 })
  })

  it('buys nothing with too few points and stops at the top levels', () => {
    expect(spendPoints({ ...emptyMeta(), points: 4 }, DEFS).bought).toEqual([])
    const all = spendPoints({ ...emptyMeta(), points: 1000 }, DEFS)
    expect(all.meta.perks).toEqual({ seedMoney: 3, goodName: 2, biggerStall: 1 })
    expect(all.meta.points).toBe(1000 - (6 + 9 + 12 + 5 + 8 + 10))
  })
})

describe('spendPoints with the starter kitchen', () => {
  const kit = blueprintOf(createGame(DEFS, 'k'), DEFS)

  it('buys the kitchen first once one is saved, and skips it (not stops) while none is', () => {
    const withKit = spendPoints({ ...emptyMeta(), points: 35, starterKit: kit }, DEFS, KIT_SPEND_ORDER)
    expect(withKit.bought).toEqual(['starterKit', 'seedMoney', 'seedMoney', 'seedMoney'])
    expect(withKit.meta.points).toBe(0)
    const without = spendPoints({ ...emptyMeta(), points: 35 }, DEFS, KIT_SPEND_ORDER)
    expect(without.bought).toEqual(['seedMoney', 'seedMoney', 'seedMoney', 'goodName'])
  })
})

describe('house rules in the harness', () => {
  it('the spend policy never buys a rule; a granted rule is free, at its top level and switched on', () => {
    const spent = spendPoints({ ...emptyMeta(), points: 1000 }, DEFS, KIT_SPEND_ORDER)
    expect(Object.keys(spent.meta.perks).sort()).toEqual(['biggerStall', 'goodName', 'seedMoney'])
    const given = grantRules(spent.meta, DEFS, ['coldRoom', 'nightShelf'])
    expect(given.points).toBe(spent.meta.points)
    expect(given.perks).toEqual({ ...spent.meta.perks, coldRoom: 2, nightShelf: 1 })
    expect(given.activeRules).toEqual(['coldRoom', 'nightShelf'])
  })

  it('compares run 2 of one seed with and without each rule, on the same run-2 seed', () => {
    const variants = runRuleCompare(DEFS, { maxDays: 60, seeds: 1 })
    expect(variants.map((v) => v.id)).toEqual(['baseline', 'coldRoom', 'nightShelf', 'supplier', 'trendsetter', 'pressPass', 'coldRoom+nightShelf'])
    for (const v of variants) {
      expect(v.runs.map((r) => r.seed)).toEqual(['journey-1-run2'])
      expect(v.runs[0].state.rules).toEqual(v.rules.length === 0 ? undefined : Object.fromEntries(v.rules.map((r) => [r, r === 'coldRoom' ? 2 : 1])))
    }
    const lines = formatRuleCompare(variants).join('\n')
    expect(lines).toContain('coldRoom+nightShelf')
    expect(lines).toContain('ingredient cost % of sales')
  }, 360_000) // seven two-run journeys: over 100 s on a loaded machine
})

describe('--meta journey', () => {
  it('plays run 2 on the next run seed after franchising run 1', () => {
    const s = runMetaSeed(DEFS, 'journey-1', { maxDays: 60 }, 2)
    expect(s.problem).toBeNull()
    expect(s.runs.map((r) => r.seed)).toEqual(['journey-1', 'journey-1-run2'])
    expect(s.earned[0].total).toBeGreaterThan(0)
    expect(s.runs[1].failures).toEqual([])
    expect(s.runs[1].wonDay).not.toBeNull()
    expect(formatMetaPoints([s]).join('\n')).toContain('FP')
    expect(formatMetaMedians([s], 2)).toHaveLength(2)
  }, 120_000)
})

describe('--meta journey with prestige tiers', () => {
  // A cheap tier 1 (1 point) so the rank-up happens after run 1; the real table costs 40 (the player never saves up for it).
  const CHEAP = { ...DEFS, prestige: [{ tier: 1, name: 'Bronze', cost: 1, rentPercent: 125, pointsPercent: 125, ruleSlots: 3, branchMax: 3 }] }

  it('without the flag every run is tier 0 and nothing is ranked up', () => {
    const s = runMetaSeed(CHEAP, 'journey-1', { maxDays: 60 }, 2)
    expect(s.tiers).toEqual([0, 0])
    expect(s.runs[1].state.prestige).toBeUndefined()
  }, 120_000)

  it('ranks up first when affordable, plays the next run at that tier and reports it', () => {
    const s = runMetaSeed(CHEAP, 'journey-1', { maxDays: 60 }, 2, KIT_SPEND_ORDER, [], true)
    expect(s.problem).toBeNull()
    expect(s.tiers).toEqual([0, 1])
    expect(s.runs[1].state.prestige).toBe(1)
    expect(s.runFp).toHaveLength(2)
    const text = formatMetaPrestige([s], 2, DEFS).join('\n')
    expect(text).toContain('run 2 (tier 1: 1)')
    expect(text).toContain('tier 1  seeds 1')
  }, 120_000)

  it('the real tier costs more than a first run earns, so run 2 stays at tier 0', () => {
    const s = runMetaSeed(DEFS, 'journey-1', { maxDays: 60 }, 2, KIT_SPEND_ORDER, [], true)
    expect(s.earned[0].total).toBeLessThan(40)
    expect(s.tiers).toEqual([0, 0])
  }, 120_000)
})

describe('--start-tier', () => {
  it('startTierMeta stands at the tier with a history run at it, so ranking up from it stays valid', () => {
    const m = startTierMeta(1)
    expect(prestigeOf(m)).toBe(1)
    expect(m.runsCompleted).toBe(0)
    expect(rankUp({ ...m, points: 60 }, DEFS)).toEqual({ ok: true, meta: { ...m, points: 0, prestige: 2 } })
    expect(rankUp({ ...startTierMeta(3), points: 99 }, DEFS)).toEqual({ ok: false, reason: 'top tier reached' })
  })

  it('run 1 is played at the start tier and reported as such', () => {
    const s = runMetaSeed(DEFS, 'journey-1', { maxDays: 60 }, 2, KIT_SPEND_ORDER, [], false, 3)
    expect(s.problem).toBeNull()
    expect(s.tiers).toEqual([3, 3])
    expect(s.runs[0].state.prestige).toBe(3)
    expect(s.runs[1].state.prestige).toBe(3)
  }, 180_000)
})

describe('--meta journey with the starter kitchen', () => {
  it('run 2 starts with the saved stall lines built, rejects nothing and upgrades sooner than run 1', () => {
    const s = runMetaSeed(DEFS, 'journey-1', { maxDays: 60 }, 2, KIT_SPEND_ORDER)
    expect(s.problem).toBeNull()
    expect(s.bought[0]).toContain('starterKit')
    expect(s.runs[1].failures).toEqual([])
    expect(s.runs[1].wonDay).not.toBeNull()
    expect(s.runs[1].upgradeDay ?? 99).toBeLessThan(s.runs[0].upgradeDay ?? 0)
    // the library holds run 1's kitchen in the first slot and run 2 starts with it
    expect(s.library[0]).toEqual([1, null, null])
    expect(s.startedWith[0]).toBe(1)
    expect(formatMetaLibrary([s]).join(' ')).toContain('after run 1: [1 - -] -> run 2 starts with run 1')
  }, 120_000)
})

describe('--meta library policy', () => {
  it('without the starter kitchen perk the next run starts empty even with a saved kitchen', () => {
    const s = runMetaSeed(DEFS, 'journey-1', { maxDays: 60 }, 2, SPEND_ORDER)
    expect(s.library[0]).toEqual([1, null, null])
    expect(s.startedWith[0]).toBeNull()
  }, 120_000)

  it('three runs: each run saves into the next free slot and the newest kitchen starts the next run', () => {
    const s = runMetaSeed(DEFS, 'journey-1', { maxDays: 60 }, 3, KIT_SPEND_ORDER)
    expect(s.problem).toBeNull()
    expect(s.library).toEqual([[1, null, null], [1, 2, null]])
    expect(s.startedWith).toEqual([1, 2])
    expect(s.runs[2].failures).toEqual([])
  }, 240_000)
})

describe('spendWithRules (scripted player buys rules)', () => {
  const kit = blueprintOf(createGame(DEFS, 'k'), DEFS)
  const withKit = (points: number) => ({ ...emptyMeta(), points, starterKit: kit })

  it('buys the kitchen first, then the wanted rules at their top level, switches them on, and spends the leftover the old way', () => {
    const r = spendWithRules(withKit(46), DEFS, ['coldRoom', 'trendsetter'])
    expect(r.bought).toEqual(['starterKit', 'coldRoom', 'coldRoom', 'trendsetter', 'seedMoney', 'goodName'])
    expect(r.rules).toEqual(['coldRoom', 'trendsetter'])
    expect(r.ruleSpent).toBe(24)
    expect(r.meta.points).toBe(46 - 8 - 24 - 6 - 5)
    expect(r.meta.perks).toEqual({ starterKit: 1, coldRoom: 2, trendsetter: 1, seedMoney: 1, goodName: 1 })
    expect(activeRulesOf(r.meta, DEFS)).toEqual(['coldRoom', 'trendsetter'])
  })

  it('skips an unaffordable rule (not partly bought) and tries the next; the leftover goes the old way', () => {
    // 8 kit, 15 left: coldRoom needs 16 in all, nightShelf 8 fits
    const r = spendWithRules(withKit(23), DEFS, ['coldRoom', 'nightShelf'])
    expect(r.rules).toEqual(['nightShelf'])
    expect(r.meta.perks.coldRoom).toBeUndefined()
    expect(r.ruleSpent).toBe(8)
    expect(r.meta.points).toBe(1)
    expect(r.bought).toEqual(['starterKit', 'nightShelf', 'seedMoney'])
  })

  it('switches on at most two rules', () => {
    const r = spendWithRules(withKit(500), DEFS, ['nightShelf', 'supplier', 'trendsetter', 'pressPass'])
    expect(r.rules).toEqual(['nightShelf', 'supplier'])
    expect(activeRulesOf(r.meta, DEFS)).toEqual(['nightShelf', 'supplier'])
    expect(r.meta.perks.trendsetter).toBeUndefined()
  })

  it('without rules or a saved kitchen it behaves like the old order, and the old order itself is unchanged', () => {
    const none = spendWithRules(withKit(35), DEFS, [])
    expect(none.bought).toEqual(spendPoints(withKit(35), DEFS, KIT_SPEND_ORDER).bought)
    expect(none.meta.activeRules).toBeUndefined()
    const noKit = spendWithRules({ ...emptyMeta(), points: 30 }, DEFS, ['trendsetter'])
    expect(noKit.bought).toEqual(['trendsetter', 'seedMoney', 'seedMoney', 'goodName'])
    expect(KIT_SPEND_ORDER).toEqual(['starterKit', 'seedMoney', 'goodName', 'biggerStall'])
  })
})

describe('spend comparison helpers', () => {
  it('lists the policies, the cheapest pair and ranks by median chain day, then mean, then FP', () => {
    expect(cheapestPair(DEFS)).toEqual(['nightShelf', 'supplier'])
    expect(spendPolicies(DEFS).map((p) => p.id)).toEqual([
      'current', 'kit+coldRoom', 'kit+nightShelf', 'kit+supplier', 'kit+trendsetter', 'kit+pressPass', 'kit+nightShelf+supplier (cheapest)',
      'kit+trendsetter+pressPass (previous best)',
    ])
    expect(compareFinish({ chainDay: 20, chainDayMean: 25, fp: 1 }, { chainDay: 21, chainDayMean: 10, fp: 9 })).toBeLessThan(0)
    expect(compareFinish({ chainDay: 20, chainDayMean: 21, fp: 1 }, { chainDay: 20, chainDayMean: 22, fp: 9 })).toBeLessThan(0)
    expect(compareFinish({ chainDay: 20, chainDayMean: 21, fp: 9 }, { chainDay: 20, chainDayMean: 21, fp: 1 })).toBeLessThan(0)
    expect(compareFinish({ chainDay: null, chainDayMean: null, fp: 5 }, { chainDay: 40, chainDayMean: 40, fp: 1 })).toBeGreaterThan(0)
    expect(bestPair([])).toEqual([])
    expect(countRules([['a', 'b'], ['a'], []])).toBe('a 2, b 1')
    expect(countRules([[]])).toBe('-')
  })

  it('plays run 2 once per policy on the same seed, with the rules bought and switched on, and prints one row each plus a verdict', () => {
    const policies = runSpendCompare(DEFS, { maxDays: 60, seeds: 1 })
    expect(policies).toHaveLength(10)
    for (const p of policies) {
      expect(p.runs.map((r) => r.seed)).toEqual(['journey-1-run2'])
      if (p.rules.length === 0 && p.need !== true) expect(p.runs[0].state.rules).toBeUndefined()
      else expect(Object.keys(p.runs[0].state.rules ?? {}).sort()).toEqual(p.boughtRules[0].slice().sort())
    }
    expect(policies[policies.length - 1].id).toContain('(best pair)')
    const lines = formatSpendCompare(policies)
    expect(lines).toHaveLength(2 + policies.length + 2 + 1) // header, rows, need picks (title + 1 seed), verdict
    expect(policies.find((p) => p.need === true)?.needs).toHaveLength(1)
    expect(lines.join('\n')).toContain('rules picked by need per seed')
    expect(lines[lines.length - 1]).toMatch(/^verdict: fastest /)
    expect(lines.join('\n')).toContain('rules bought')
  }, 600_000) // nine two-run journeys: slow on a loaded machine
})

describe('rule choice by kitchen need', () => {
  const day = (over: Partial<DayLog>): DayLog => ({ tier: 'restaurant', sales: 0, ingredientCost: 0, wasteSpoiled: 0, wasteOvernight: 0, trend: null, trendServed: 0, critic: null, ...over }) as DayLog
  const unit = (() => {
    const raws = Object.values(DEFS.items).filter((i) => i.kind === 'raw' && i.cost !== undefined).map((i) => i.cost as number)
    return raws.reduce((a, b) => a + b, 0) / raws.length
  })()
  const price = (id: string): number => DEFS.perks!.find((p) => p.id === id)!.costs.reduce((a, b) => a + b, 0)

  it('scores each rule in cents per restaurant day per franchise point, and ignores stall days', () => {
    const days = [
      day({ tier: 'stall', wasteSpoiled: 999, ingredientCost: 99999, sales: 99999 }),
      // 10 spoiled in service + 4 left at close; the critic served with 4 stars; trend dish sold 5
      day({ wasteSpoiled: 14, wasteOvernight: 4, ingredientCost: 1000, sales: 5000, trend: 'salad', trendServed: 5, critic: { stars: 4, served: true } }),
      day({ wasteSpoiled: 0, wasteOvernight: 0, ingredientCost: 1000, sales: 3000 }),
    ]
    const n = ruleNeeds(days, DEFS)
    expect(n.coldRoom).toBeCloseTo((5 * unit * 0.6) / price('coldRoom'), 6)
    expect(n.nightShelf).toBeCloseTo((2 * unit * 0.75) / price('nightShelf'), 6)
    expect(n.supplier).toBeCloseTo(1000 * 0.1 / price('supplier'), 6)
    expect(n.trendsetter).toBeCloseTo(((5 * DEFS.dishes.salad.refPrice) / 2) * 0.2 / price('trendsetter'), 6)
    expect(n.pressPass).toBeCloseTo((4000 * 0.3 * 0.5) / price('pressPass'), 6)
    expect(Object.keys(n)).toEqual(['coldRoom', 'nightShelf', 'supplier', 'trendsetter', 'pressPass'])
    expect(Object.values(ruleNeeds([], DEFS)).every((v) => v === 0)).toBe(true)
  })

  it('a lost critic or fewer than 4 stars is no write-up', () => {
    const days = [day({ sales: 1000, critic: { stars: 3, served: true } }), day({ sales: 1000, critic: { stars: 5, served: false } })]
    expect(ruleNeeds(days, DEFS).pressPass).toBe(0)
  })

  it('orders rules best first and by defs order on a tie', () => {
    expect(needRules({ coldRoom: 1, nightShelf: 3, supplier: 3, trendsetter: 0, pressPass: 2 })).toEqual(['nightShelf', 'supplier', 'pressPass', 'coldRoom', 'trendsetter'])
    expect(needRules({ a: 0, b: 0, c: 0 })).toEqual(['a', 'b', 'c'])
  })

  const kit = blueprintOf(createGame(DEFS, 'k'), DEFS)
  const needs = { coldRoom: 9, nightShelf: 8, supplier: 7, trendsetter: 6, pressPass: 5 }

  it('buys the kitchen first, then the two best rules, at most two', () => {
    const r = spendByNeed({ ...emptyMeta(), points: 60, starterKit: kit }, DEFS, needs)
    expect(r.bought.slice(0, 1)).toEqual(['starterKit'])
    expect(r.rules).toEqual(['coldRoom', 'nightShelf'])
  })

  it('skips a rule it cannot afford and takes the next best', () => {
    // 8 kit + 8 for night shelf fits; cold room needs 16 of the 15 left
    const r = spendByNeed({ ...emptyMeta(), points: 23, starterKit: kit }, DEFS, needs)
    expect(r.rules).toEqual(['nightShelf', 'supplier'].slice(0, r.rules.length))
    expect(r.rules).not.toContain('coldRoom')
    expect(r.meta.perks.coldRoom).toBeUndefined()
  })

  it('the existing policies are unchanged', () => {
    expect(spendPolicies(DEFS).some((p) => p.need === true)).toBe(false)
    expect(bestPair([])).toEqual([])
  })
})
