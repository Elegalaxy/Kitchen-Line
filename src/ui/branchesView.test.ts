// Tests for the Branches tab view helpers: KPIs, the next-site card with its reasons, branch cards and the summary rows.

import { describe, expect, it } from 'vitest'
import { chainReady, DEFS, must } from '../sim/chainKit.ts'
import type { GameState } from '../sim/types.ts'
import { formatMoney } from './format.ts'
import { branchCards, branchKpis, branchReason, branchSummary, nextSiteView, rentHint, signedMoney } from './branchesView.ts'
import { scaledRent } from '../sim/prestige.ts'
import { SEASON_DAYS } from '../sim/constants.ts'
import type { Defs } from '../sim/types.ts'

function withBranch(): GameState {
  return must(chainReady(), { type: 'openBranch' })
}

describe('branchesView', () => {
  it('formats signed money', () => {
    expect(signedMoney(1200)).toBe('+$12.00')
    expect(signedMoney(-350)).toBe('-$3.50')
    expect(signedMoney(0)).toBe('$0.00')
  })

  it('maps reasons to visible text', () => {
    expect(branchReason(null, 100)).toBeNull()
    expect(branchReason('cannot afford', 12345)).toBe('Needs $123.45')
    expect(branchReason('wrong phase', 0)).toContain('Only between days')
    expect(branchReason('branch limit', 0)).toBe('You already have as many branches as you can run')
  })

  it('shows the next site and its cost before any branch exists', () => {
    const s = chainReady()
    const v = nextSiteView(s, DEFS)
    expect(v).not.toBeNull()
    expect(v?.reason).toBeNull()
    expect(v?.totalText).toMatch(/^\$/)
    expect(branchKpis(s)).toMatchObject({ countText: '0 / 3', lastNightText: '–', chainProfitText: '$0.00' })
    expect(branchCards(s, DEFS)).toEqual([])
  })

  it('explains why the open button is disabled', () => {
    const poor = { ...chainReady(), money: 0 }
    expect(nextSiteView(poor, DEFS)?.reason).toMatch(/^Needs \$/)
    const service = { ...chainReady(), phase: 'service' as const }
    expect(nextSiteView(service, DEFS)?.reason).toContain('Only between days')
  })

  it('lists a branch as up to date, then flags a changed flagship', () => {
    const s = withBranch()
    expect(nextSiteView(s, DEFS)).not.toBeNull()
    const [card] = branchCards(s, DEFS)
    expect(card.badge).toBe('Up to date')
    expect(card.refitReason).toBe('The kitchen is the same as the branch already has')
    const changed = must(s, { type: 'place', kind: 'belt', x: 6, y: 4, dir: 1 })
    const [c2] = branchCards(changed, DEFS)
    expect(c2.badge).toBe('Flagship changed')
    expect(c2.refitReason).toBeNull()
    expect(c2.refitCostText).toMatch(/^\$/)
  })

  it('has no summary rows without branches and sums them with', () => {
    expect(branchSummary(chainReady(), DEFS)).toBeNull()
    const s = withBranch()
    s.lastDay = { ...(s.lastDay as NonNullable<GameState['lastDay']>), sales: 1000, ingredientCost: 400, branches: [{ id: 1, net: 500, rent: 100 }] }
    const sum = branchSummary(s, DEFS)
    expect(sum?.rows).toHaveLength(1)
    expect(sum?.totalNet).toBe(500)
    expect(sum?.chainTotal).toBe(600 + 500)
    expect(branchKpis(s).lastNightText).toBe('+$5.00')
  })
})

describe('branchesView retest', () => {
  it('shows the fee, the last test day and why a retest is unavailable', () => {
    const s = withBranch()
    const [today] = branchCards(s, DEFS)
    expect(today.retestFeeText).toBe('$50.00')
    expect(today.retestReason).toBe('Already tested today: try again tomorrow')
    expect(today.lastTestedText).toBe(`Day ${s.day}`)
    const later = { ...s, day: s.day + 1 }
    expect(branchCards(later, DEFS)[0].retestReason).toBeNull()
    expect(branchCards(later, DEFS)[0].lastTestedText).toBe(`Day ${s.day}`)
    expect(branchCards({ ...later, money: 0 }, DEFS)[0].retestReason).toBe('Needs $50.00')
    expect(branchCards({ ...later, phase: 'service' }, DEFS)[0].retestReason).toContain('Only between days')
  })

  it('names the season of the test day when the game has seasons', () => {
    const seasons: Defs = { ...DEFS, seasons: [{ id: 'spring', name: 'Spring', emoji: '', costPercent: {}, tastePercent: {}, branchPercent: 100 }] }
    const s = withBranch()
    expect(branchCards(s, seasons)[0].lastTestedText).toBe(`Day ${s.day} · Spring`)
  })

  it('hints at a retest once the season has changed', () => {
    const season = (id: string, name: string) => ({ id, name, emoji: '', costPercent: {}, tastePercent: {}, branchPercent: 100 })
    const seasons: Defs = { ...DEFS, seasons: [season('spring', 'Spring'), season('summer', 'Summer'), season('autumn', 'Autumn'), season('winter', 'Winter')] }
    const s = withBranch()
    expect(branchCards(s, seasons)[0].seasonHint).toBeNull()
    expect(branchCards({ ...s, day: s.day + SEASON_DAYS }, seasons)[0].seasonHint).toBe('Now Summer: a retest may change the result')
    // The same season a year later is not a change.
    expect(branchCards({ ...s, day: s.day + 4 * SEASON_DAYS }, seasons)[0].seasonHint).toBeNull()
  })
})

describe('branchesView close', () => {
  it('shows the refund and blocks closing outside the build phase with the refit reason', () => {
    const s = withBranch()
    const [card] = branchCards(s, DEFS)
    expect(card.closeReason).toBeNull()
    expect(card.closeRefundText).toBe(formatMoney(Math.floor(s.branches![0].blueprint.value / 2)))
    const [busy] = branchCards({ ...s, phase: 'service' }, DEFS)
    expect(busy.closeReason).toContain('Only between days')
    expect(busy.closeReason).toBe(busy.refitReason)
  })
})

describe('branchesView prestige', () => {
  const TIERED: Defs = {
    ...DEFS,
    prestige: [
      { tier: 1, name: 'Bronze', cost: 40, rentPercent: 125, pointsPercent: 125, ruleSlots: 3, branchMax: 3 },
      { tier: 2, name: 'Silver', cost: 60, rentPercent: 150, pointsPercent: 150, ruleSlots: 3, branchMax: 4 },
    ],
  }

  it('shows nothing extra at tier 0', () => {
    const s = chainReady()
    expect(rentHint(s, TIERED)).toBeNull()
    expect(nextSiteView(s, TIERED)?.rentHint).toBeNull()
    expect(branchKpis(s, TIERED).countText).toBe('0 / 3')
  })

  it('scales the rent and names the tier', () => {
    const s = chainReady()
    s.prestige = 1
    const area = nextSiteView(s, TIERED)
    const base = nextSiteView(chainReady(), TIERED)
    expect(area?.rentHint).toBe('Rent +25% (prestige Bronze)')
    expect(area?.name).toBe(base?.name)
    expect(area?.rentText).toBe(`${formatMoney(scaledRent(s, TIERED, TIERED.branchAreas?.find((a) => a.name === area?.name)?.rent ?? 0))} / night`)
    const opened = must(s, { type: 'openBranch' }, TIERED)
    const [card] = branchCards(opened, TIERED)
    expect(card.rentHint).toBe('Rent +25% (prestige Bronze)')
    expect(card.rentText).not.toBe(branchCards({ ...opened, prestige: undefined }, TIERED)[0].rentText)
  })

  it('the limit and the next-site card follow the tier', () => {
    for (const [tier, shown] of [[1, false], [2, true]] as const) {
      let s = chainReady()
      s.prestige = tier
      s.money = 100_000_000
      for (let i = 0; i < 3; i += 1) s = must(s, { type: 'openBranch' }, TIERED)
      expect(branchKpis(s, TIERED).countText).toBe(`3 / ${tier === 1 ? 3 : 4}`)
      expect(nextSiteView(s, TIERED) !== null, `tier ${tier}`).toBe(shown)
    }
  })
})
