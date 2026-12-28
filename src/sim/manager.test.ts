// Tests for branch managers, local tastes and local menus (GAME_DESIGN 8.1).

import { describe, expect, it } from 'vitest'
import { blueprintOf } from './blueprint.ts'
import { branchDayResult, branchSeed, localMenu, localPrice, prunedLocal, testBranch } from './branches.ts'
import { area, chainReady, DEFS, friesKitchen, must } from './chainKit.ts'
import { applyCommand } from './commands.ts'
import { BRANCH_MENU_FEE, MANAGER_WAGE } from './constants.ts'
import { stateHash } from './hash.ts'
import { nightNoisePercent, runBranchNights } from './nights.ts'
import type { Command, Defs, GameState } from './types.ts'

const open = (): GameState => must(chainReady(), { type: 'openBranch' })
const idOf = (s: GameState): number => s.branches![0].id
const hired = (): GameState => {
  const s = open()
  return must(s, { type: 'setManager', id: idOf(s), hired: true })
}
const reason = (s: GameState, cmd: Command, defs: Defs = DEFS): string | null => {
  const r = applyCommand(s, defs, cmd).result
  return r.ok ? null : r.reason
}
const setMenu = (s: GameState, pricePercent: 90 | 100 | 110, off: string[] = []): Command => ({ type: 'setBranchMenu', id: idOf(s), off, pricePercent })

describe('local tastes', () => {
  const s = friesKitchen()
  const bp = blueprintOf(s, DEFS)
  const ctx = { seed: branchSeed(s.seed, 1), day: s.day, ratings: s.ratings }
  const twoDishes: Defs = {
    ...DEFS,
    dishes: { ...DEFS.dishes, soup: { id: 'soup', name: 'Soup', emoji: '', refPrice: 300, popularity: 3, startsUnlocked: true, unlockCost: 0 } },
  }

  it('shifts what the test day sells and leaves the defs alone', () => {
    const plain = branchDayResult(bp, area(40), ctx, twoDishes)
    const liked = branchDayResult(bp, { ...area(40), tastePercent: { fries: 200, soup: 50 } }, ctx, twoDishes)
    const disliked = branchDayResult(bp, { ...area(40), tastePercent: { fries: 25, soup: 200 } }, ctx, twoDishes)
    expect(liked.served).toBeGreaterThan(disliked.served)
    expect(plain.served).toBeGreaterThanOrEqual(disliked.served)
    expect(twoDishes.dishes.fries.popularity).toBe(3)
  })
  it('scales the budget', () => {
    const rich = branchDayResult(bp, { ...area(100), budgetPercent: 200 }, ctx, DEFS)
    const poor = branchDayResult(bp, { ...area(100), budgetPercent: 50 }, ctx, DEFS)
    expect(rich.sales).toBeGreaterThan(poor.sales)
  })
})

describe('manager', () => {
  it('narrows the noise to 100 to 110', () => {
    const all = Array.from({ length: 300 }, (_, day) => nightNoisePercent('demo', 1, day, true))
    expect(Math.min(...all)).toBe(100)
    expect(Math.max(...all)).toBe(110)
    expect(Math.min(...Array.from({ length: 300 }, (_, day) => nightNoisePercent('demo', 1, day)))).toBe(90)
  })
  it('books the wage with the rent and leaves the flagship streams alone', () => {
    const s = hired()
    const rng = JSON.stringify(s.rng)
    const night = structuredClone(s)
    runBranchNights(night, DEFS)
    const [row] = night.today.branches!
    expect(row.wage).toBe(MANAGER_WAGE)
    expect(night.money).toBe(s.money + row.net)
    expect(JSON.stringify(night.rng)).toBe(rng)
  })
  it('costs nothing to hire and dismissing without a local menu runs no test', () => {
    const s = open()
    const h = must(s, { type: 'setManager', id: idOf(s), hired: true })
    expect(h.money).toBe(s.money)
    expect(h.branches![0].manager).toBe(true)
    const d = must(h, { type: 'setManager', id: idOf(s), hired: false })
    expect('manager' in d.branches![0]).toBe(false)
    expect(d.branches![0].expected).toEqual(s.branches![0].expected)
  })
  it('refuses a menu without a manager, the unchanged menu and no main dish', () => {
    expect(reason(open(), setMenu(open(), 110))).toBe('no manager')
    const s = hired()
    expect(reason(s, setMenu(s, 100))).toBe('menu unchanged')
    expect(reason(s, setMenu(s, 100, ['fries']))).toBe('invalid command')
    expect(reason(s, setMenu(s, 100, ['nope']))).toBe('invalid command')
    expect(reason({ ...s, money: BRANCH_MENU_FEE - 1 }, setMenu(s, 110))).toBe('cannot afford')
  })
  it('applies a price level for the fee, keeps the blueprint and dismissing restores the standard menu', () => {
    const s = hired()
    const flag = stateHash(friesKitchen())
    const next = must(s, setMenu(s, 110))
    const b = next.branches![0]
    expect(next.money).toBe(s.money - BRANCH_MENU_FEE)
    expect(b.local).toEqual({ off: [], pricePercent: 110 })
    expect(b.blueprint).toEqual(s.branches![0].blueprint)
    expect(b.expected).toEqual(testBranch(s, DEFS, b.blueprint, DEFS.branchAreas!.find((a) => a.id === b.areaId)!, b.id, b.local))
    expect(stateHash(friesKitchen())).toBe(flag)
    const back = must(next, { type: 'setManager', id: idOf(s), hired: false })
    expect(back.money).toBe(next.money)
    expect(back.branches![0].local).toBeUndefined()
    expect(back.branches![0].expected).toEqual(s.branches![0].expected)
  })
  it('tests the branch without a dish that is switched off', () => {
    const two: Defs = {
      ...DEFS,
      dishes: { ...DEFS.dishes, soup: { id: 'soup', name: 'Soup', emoji: '', refPrice: 300, popularity: 3, startsUnlocked: true, unlockCost: 0 } },
    }
    const s = hired()
    s.branches![0].blueprint.menu.push({ dish: 'soup', price: 300 })
    const next = must(s, setMenu(s, 100, ['soup']), two)
    const b = next.branches![0]
    expect(b.local).toEqual({ off: ['soup'], pricePercent: 100 })
    expect(b.blueprint.menu.map((m) => m.dish)).toContain('soup')
    expect(localMenu(b.blueprint, b.local, two).menu.map((m) => m.dish)).toEqual(['fries'])
    expect(b.expected).toEqual(testBranch(s, two, b.blueprint, two.branchAreas!.find((a) => a.id === b.areaId)!, b.id, b.local))
  })
  it('keeps the local menu through a refit', () => {
    const s = hired()
    let next = must(s, setMenu(s, 90))
    next = must(next, { type: 'place', kind: 'belt', x: 6, y: 4, dir: 1 })
    next = must(next, { type: 'refitBranch', id: idOf(s) })
    expect(next.branches![0].local).toEqual({ off: [], pricePercent: 90 })
    expect(next.branches![0].manager).toBe(true)
    expect(next.branches![0].refits).toBe(1)
  })
})

describe('local menu', () => {
  it('rounds to 10 cents and stays inside the price limits', () => {
    expect(localPrice(450, 110, 450)).toBe(500)
    expect(localPrice(450, 90, 450)).toBe(410)
    expect(localPrice(230, 90, 450)).toBe(230)
    expect(localPrice(1350, 110, 450)).toBe(1350)
  })
  it('prunes dishes the blueprint no longer has and never drops every main dish', () => {
    const bp = blueprintOf(friesKitchen(), DEFS)
    expect(prunedLocal(bp, { off: ['soup'], pricePercent: 110 }, DEFS)).toEqual({ off: [], pricePercent: 110 })
    expect(prunedLocal(bp, { off: ['soup'], pricePercent: 100 }, DEFS)).toBeUndefined()
    expect(prunedLocal(bp, { off: ['fries'], pricePercent: 100 }, DEFS)).toBeUndefined()
    expect(localMenu(bp, undefined, DEFS)).toBe(bp)
  })
})
