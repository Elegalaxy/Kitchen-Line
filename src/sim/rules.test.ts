// Tests for the house rule effects (GAME_DESIGN 8.2): neutral values without rules, each rule's numbers,
// level clamping, ignored ids, and the content table (five rule perks, their costs).

import { describe, expect, it } from 'vitest'
import { DEFS as BASE } from './chainKit.ts'
import { RULE_SLOTS } from './constants.ts'
import { isRulePerk, ruleEffects, spoilLife } from './rules.ts'
import type { Defs, PerkDef } from './types.ts'

const PERKS: PerkDef[] = [
  { id: 'seedMoney', name: 'Seed', emoji: '', costs: [6], effect: { startMoney: 100 } },
  { id: 'coldRoom', name: 'Cold room', emoji: '', costs: [8, 12], effect: { rule: 'coldRoom' } },
  { id: 'nightShelf', name: 'Night shelf', emoji: '', costs: [10], effect: { rule: 'nightShelf' } },
  { id: 'supplier', name: 'Supplier', emoji: '', costs: [10], effect: { rule: 'supplier' } },
  { id: 'trendsetter', name: 'Trendsetter', emoji: '', costs: [8], effect: { rule: 'trendsetter' } },
  { id: 'pressPass', name: 'Press pass', emoji: '', costs: [8], effect: { rule: 'pressPass' } },
]
const DEFS: Defs = { ...BASE, perks: PERKS }

const NEUTRAL = { spoilPercent: 100, keepPassShelf: false, fixedPantryPercent: null, trendBonusPercent: 0, criticPatience: 240, criticWeight: 10, writeUpPercent: 0 }

describe('ruleEffects', () => {
  it('is neutral without rules, with empty rules and without perk defs', () => {
    expect(ruleEffects({}, DEFS)).toEqual(NEUTRAL)
    expect(ruleEffects({ rules: {} }, DEFS)).toEqual(NEUTRAL)
    expect(ruleEffects({ rules: { coldRoom: 2 } }, { ...BASE, perks: undefined })).toEqual(NEUTRAL)
  })

  it('gives each rule its numbers', () => {
    expect(ruleEffects({ rules: { coldRoom: 1 } }, DEFS)).toEqual({ ...NEUTRAL, spoilPercent: 150 })
    expect(ruleEffects({ rules: { coldRoom: 2 } }, DEFS)).toEqual({ ...NEUTRAL, spoilPercent: 200 })
    expect(ruleEffects({ rules: { nightShelf: 1 } }, DEFS)).toEqual({ ...NEUTRAL, keepPassShelf: true })
    expect(ruleEffects({ rules: { supplier: 1 } }, DEFS)).toEqual({ ...NEUTRAL, fixedPantryPercent: 90 })
    expect(ruleEffects({ rules: { trendsetter: 1 } }, DEFS)).toEqual({ ...NEUTRAL, trendBonusPercent: 20 })
    expect(ruleEffects({ rules: { pressPass: 1 } }, DEFS)).toEqual({ ...NEUTRAL, criticPatience: 360, criticWeight: 15, writeUpPercent: 25 })
  })

  it('combines two rules, clamps levels, and ignores unknown ids, starting perks and level 0', () => {
    expect(ruleEffects({ rules: { coldRoom: 9, nightShelf: 1 } }, DEFS)).toEqual({ ...NEUTRAL, spoilPercent: 200, keepPassShelf: true })
    expect(ruleEffects({ rules: { ghost: 1, seedMoney: 1, supplier: 0 } }, DEFS)).toEqual(NEUTRAL)
  })
})

describe('spoilLife and isRulePerk', () => {
  it('rounds the longer life and keeps the base at 100 percent', () => {
    expect(spoilLife(600, 100)).toBe(600)
    expect(spoilLife(600, 150)).toBe(900)
    expect(spoilLife(5, 150)).toBe(8)
  })

  it('knows which perks are rules', () => {
    expect(PERKS.filter(isRulePerk).map((p) => p.id)).toEqual(['coldRoom', 'nightShelf', 'supplier', 'trendsetter', 'pressPass'])
  })

  it('has two rule slots', () => {
    expect(RULE_SLOTS).toBe(2)
  })
})
