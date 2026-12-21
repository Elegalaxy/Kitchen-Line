// Tests for the franchise view helper (GAME_DESIGN 8.2).

import { describe, expect, it } from 'vitest'
import { DEFS } from '../content/index.ts'
import { emptyMeta, franchisePoints } from '../sim/franchise.ts'
import type { MetaState } from '../sim/types.ts'
import { franchiseView, kitLabel, patienceText, prestigeBadge, prestigeView, STALE_KIT_WARNING } from './franchiseView.ts'
import { applyCheat, newGameState } from './store.ts'

const won = applyCheat(DEFS, newGameState(DEFS, 'friesSaladLine'), 'chainwon')
const fp = franchisePoints(won).total

describe('franchiseView', () => {
  it('lists the four point parts and the balance', () => {
    const v = franchiseView(won, emptyMeta(), DEFS, [])
    expect(v.rows.map((r) => r.id)).toEqual(['chain', 'earnings', 'speed', 'reputation'])
    expect(v.rows[0].text).toBe('+10')
    expect(v.earned).toBe(fp)
    expect(v.left).toBe(fp)
    expect(v.nextRun).toBe(2)
    expect(v.startLabel).toBe('Sell chain and start run 2')
    expect(v.blocked).toBeNull()
    expect(v.resetItems).toEqual(['Kitchen, money, goals and days of this run', 'New stall on day 1 of run 2'])
    expect(v.carryItems).toEqual([v.bookText, v.kept[1], `Points left: ${v.left}`])
  })

  it('builds a card per perk with level, next cost and next effect', () => {
    const v = franchiseView(won, emptyMeta(), DEFS, [])
    const seed = v.cards.find((c) => c.id === 'seedMoney')
    expect(seed).toMatchObject({ level: 0, maxLevel: 3, nextCost: 6, canBuy: true, reason: null, levelText: 'Level 0 / 3' })
    expect(seed?.nextEffect).toBe('+$250.00 start cash')
    expect(seed?.currentEffect).toBe('None yet')
    expect(v.cards.find((c) => c.id === 'biggerStall')?.nextEffect).toContain('10 × 8')
  })

  it('picks spend points, raise the shown level and the next cost', () => {
    const v = franchiseView(won, emptyMeta(), DEFS, ['seedMoney'])
    const seed = v.cards.find((c) => c.id === 'seedMoney')
    expect(v.spent).toBe(6)
    expect(v.left).toBe(fp - 6)
    expect(seed).toMatchObject({ level: 1, pending: 1, nextCost: 9 })
    expect(v.kept).toContain(`Points left: ${fp - 6}`)
    expect(v.kept.some((k) => k.includes('Seed money level 1'))).toBe(true)
    expect(v.carryItems).toContain(`Points left: ${fp - 6}`)
    expect(v.carryItems.some((k) => k.includes('Seed money level 1'))).toBe(true)
  })

  it('disables Buy with a reason when points run out or the perk is maxed', () => {
    const poor = franchiseView(won, { ...emptyMeta(), points: 0 }, DEFS, ['biggerStall', 'biggerStall'])
    const big = poor.cards.find((c) => c.id === 'biggerStall')
    expect(big?.canBuy).toBe(false)
    expect(big?.reason).toBe('Top level reached')
    expect(big?.levelText).toBe('Maxed (1 / 1)')
    expect(big?.nextEffect).toBeNull()
    const all = franchiseView(won, emptyMeta(), DEFS, ['biggerStall', 'seedMoney', 'seedMoney', 'seedMoney', 'goodName'])
    const good = all.cards.find((c) => c.id === 'goodName')
    if (!good?.canBuy) expect(good?.reason).toMatch(/^Needs \d+ more points$/)
  })

  it('reports the recipe book after this franchise and flags a duplicate or unbuilt chain', () => {
    const v = franchiseView(won, emptyMeta(), DEFS, [])
    expect(v.bookNames.length).toBeGreaterThan(0)
    expect(v.bookText).toMatch(/^Recipe book: \d+ dishes?$/)
    const done: MetaState = { ...emptyMeta(), runsCompleted: 1, history: [{ run: 1, seed: won.seed, days: 1, profit: 0, chainProfit: 0, points: 1 }] }
    expect(franchiseView(won, done, DEFS, []).blocked).toBe('This run is already franchised')
    expect(franchiseView(newGameState(DEFS, null), emptyMeta(), DEFS, []).blocked).toBe('Build the chain first')
    expect(franchiseView(won, done, DEFS, []).nextRun).toBe(3)
  })

  it('starter kitchen card: counts saved slots, and says a restaurant upgrade is needed when nothing can be saved', () => {
    const card = franchiseView(won, emptyMeta(), DEFS, []).cards.find((c) => c.id === 'starterKit')
    expect(card?.kitText).toBe('1 of 3 slots used after saving')
    expect(card).toMatchObject({ nextCost: 8, canBuy: true, reason: null })
    // with nothing waiting to be saved the count is what the slots hold now
    const held = franchiseView(won, { ...emptyMeta(), library: [{ run: 1, kit: won.stallKit! }, null, null] }, DEFS, [], { saveSlot: null })
    expect(held.cards.find((c) => c.id === 'starterKit')?.kitText).toBe('1 of 3 slots used')
    const bare = structuredClone(won)
    delete bare.stallKit
    const none = franchiseView(bare, emptyMeta(), DEFS, []).cards.find((c) => c.id === 'starterKit')
    expect(none).toMatchObject({ kitText: 'None saved yet', canBuy: false, reason: 'Upgrade to a restaurant in a run first' })
    // a kitchen kept from an earlier run counts when this run has none (a legacy single kit reads as slot 1)
    const kept = franchiseView(bare, { ...emptyMeta(), starterKit: won.stallKit }, DEFS, []).cards.find((c) => c.id === 'starterKit')
    expect(kept?.canBuy).toBe(true)
    // choosing "Don't save" with an empty library leaves nothing to install
    const skip = franchiseView(won, emptyMeta(), DEFS, [], { saveSlot: null }).cards.find((c) => c.id === 'starterKit')
    expect(skip).toMatchObject({ kitText: 'None saved yet', canBuy: false })
    // other cards have no kit line
    expect(franchiseView(won, emptyMeta(), DEFS, []).cards.find((c) => c.id === 'seedMoney')?.kitText).toBeNull()
  })
})

describe('franchiseView blueprint library', () => {
  const kit = won.stallKit!
  const entry = (run: number) => ({ run, kit })

  it('defaults to the first empty slot and the newest kitchen; no kit hides the choice', () => {
    const v = franchiseView(won, { ...emptyMeta(), runsCompleted: 2, library: [entry(1), null, entry(2)] }, DEFS, [])
    expect(v.saveSelected).toBe(1)
    expect(v.saveSlots.map((s) => s.empty)).toEqual([false, true, false])
    expect(v.runKitText).toMatch(/^\d+ buildings, value \$\d/)
    expect(v.useSlots.map((s) => s.empty)).toEqual([false, false, false])
    expect(v.useSelected).toBe(1)
    const bare = structuredClone(won)
    delete bare.stallKit
    const hidden = franchiseView(bare, emptyMeta(), DEFS, [])
    expect(hidden.runKitText).toBeNull()
    expect(hidden.saveSelected).toBeNull()
  })

  it('a full library defaults to Do not save; the choices are honoured and bounded', () => {
    const full = { ...emptyMeta(), runsCompleted: 3, library: [entry(1), entry(2), entry(3)] }
    expect(franchiseView(won, full, DEFS, []).saveSelected).toBeNull()
    expect(franchiseView(won, full, DEFS, [], { saveSlot: 0 }).useSelected).toBe(0)
    expect(franchiseView(won, full, DEFS, [], { saveSlot: 9 }).saveSelected).toBeNull()
    expect(franchiseView(won, full, DEFS, [], { saveSlot: null, useSlot: 2 }).useSelected).toBe(2)
    expect(franchiseView(won, full, DEFS, [], { useSlot: null }).useSelected).toBeNull()
    // an empty slot cannot be the one that starts the run
    const gap = { ...emptyMeta(), library: [entry(1), null, null] }
    expect(franchiseView(won, gap, DEFS, [], { saveSlot: null, useSlot: 1 }).useSelected).toBeNull()
  })

  it('shows the saved kitchens only after the perk is owned (bought now or before)', () => {
    expect(franchiseView(won, emptyMeta(), DEFS, []).kitOwned).toBe(false)
    expect(franchiseView(won, { ...emptyMeta(), points: 20 }, DEFS, ['starterKit']).kitOwned).toBe(true)
    expect(franchiseView(won, { ...emptyMeta(), perks: { starterKit: 1 } }, DEFS, []).kitOwned).toBe(true)
  })

  it('labels a kitchen with run, dishes, buildings and value', () => {
    const label = kitLabel({ run: 2, kit: { ...kit, menu: [{ dish: 'fries', price: 300 }, { dish: 'salad', price: 450 }] } }, DEFS)
    expect(label).toMatch(/^Run 2, fries \+ salad, \d+ buildings, value \$\d/)
    expect(kitLabel({ run: 1, kit: { ...kit, menu: [], unlocked: [] } }, DEFS)).toContain('no dishes')
  })

  it('repeats the decision for the confirm dialog', () => {
    const rows = (meta: MetaState, picks: string[], choices = {}) =>
      Object.fromEntries(franchiseView(won, meta, DEFS, picks, choices).confirmRows.map((r) => [r.label, r.value]))
    expect(rows(emptyMeta(), [], { saveSlot: null })).toEqual({
      'Points left': String(fp),
      'Perks bought now': 'None',
      'This kitchen saved to': 'Not saved',
      'Next run starts with': 'No saved kitchen',
    })
    const bought = rows({ ...emptyMeta(), points: 20, library: [entry(1), null, null] }, ['starterKit', 'seedMoney'], { saveSlot: 0, useSlot: 0 })
    expect(bought['Perks bought now']).toBe('Seed money level 1, Starter kitchen level 1')
    expect(bought['This kitchen saved to']).toBe('Slot 1 (replaces its kitchen)')
    expect(bought['Next run starts with']).toBe('Kitchen in slot 1')
    expect(rows(emptyMeta(), [])['This kitchen saved to']).toBe('Slot 1')
  })

  it('warns about a saved kitchen that no longer fits and never starts a run with it', () => {
    const stale = { run: 5, kit: { ...kit, width: kit.width + 1 } }
    const meta = { ...emptyMeta(), points: 40, perks: { starterKit: 1 }, library: [entry(1), stale, null] }
    const v = franchiseView(won, meta, DEFS, [], { saveSlot: null })
    expect(v.useSlots.map((s) => s.warning)).toEqual([null, STALE_KIT_WARNING, null])
    // the newest kitchen is the stale one, so the default is the newest that fits
    expect(v.useSelected).toBe(0)
    expect(franchiseView(won, meta, DEFS, [], { saveSlot: null, useSlot: 1 }).useSelected).toBeNull()
  })

  it('does not sell the perk when no saved kitchen fits', () => {
    const stale = { run: 1, kit: { ...kit, width: kit.width + 1 } }
    const meta = { ...emptyMeta(), points: 40, library: [stale, null, null] }
    const card = franchiseView(won, meta, DEFS, [], { saveSlot: null }).cards.find((c) => c.id === 'starterKit')
    expect(card?.canBuy).toBe(false)
    expect(card?.reason).toBe('No saved kitchen fits this version')
  })
})

describe('franchiseView play tier', () => {
  const owned = { coldRoom: 1, nightShelf: 1, supplier: 1 }
  const reachedSilver = { ...emptyMeta(), prestige: 2, perks: owned }

  it('lists the tiers 0 to the tier reached with their effects; the tier reached is the default', () => {
    const v = franchiseView(won, reachedSilver, DEFS, [])
    expect(v.playTier).toBe(2)
    expect(v.playTiers.map((o) => [o.tier, o.rent, o.points, o.slots, o.branches, o.reached, o.selected])).toEqual([
      [0, '100%', '+0%', '2', '3', false, false],
      [1, '125%', '+25%', '3', '3', false, false],
      [2, '150%', '+50%', '3', '4', true, true],
    ])
    expect(v.playTiers[0].name).toBe('Tier 0 · no prestige')
    expect(v.playTiers[2].name).toBe('Tier 2 · Silver')
    expect(v.confirmRows.find((r) => r.label === 'Next run played at')?.value).toBe('Tier 2 · Silver')
    expect(v.carryItems).toContain('Prestige: Tier 2 · Silver')
  })

  it('Gold shows its patience change; lower tiers none', () => {
    const v = franchiseView(won, { ...emptyMeta(), prestige: 3 }, DEFS, [])
    expect(v.playTiers.map((o) => o.patience)).toEqual([null, null, null, '▼ -20%'])
  })

  it('has one option and no row at tier 0 (nothing to choose)', () => {
    const v = franchiseView(won, emptyMeta(), DEFS, [])
    expect(v.playTiers).toHaveLength(1)
    expect(v.confirmRows.some((r) => r.label === 'Next run played at')).toBe(false)
  })

  it('a lower choice takes the played tier\'s rule slots and disables the picks above them with the tier that gives more', () => {
    const v = franchiseView(won, reachedSilver, DEFS, [], { playTier: 0 })
    expect(v.playTier).toBe(0)
    expect(v.slotsText).toBe('2 / 2')
    expect(v.rulesSelected).toHaveLength(2)
    const off = v.ruleCards.find((c) => !c.on)
    expect(off?.canToggle).toBe(false)
    expect(off?.toggleReason).toBe('3 slots from Bronze')
    expect(franchiseView(won, reachedSilver, DEFS, [], { playTier: 1 }).slotsText).toBe('3 / 3')
  })

  it('a stored choice is the default; a choice above the tier reached is clamped; a rank-up resets the stored one', () => {
    const stored = { ...reachedSilver, playTier: 1 }
    expect(franchiseView(won, stored, DEFS, []).playTier).toBe(1)
    expect(franchiseView(won, stored, DEFS, [], { playTier: 7 }).playTier).toBe(2)
    const rich = { ...stored, points: 99, history: [{ run: 1, seed: 'x', days: 1, profit: 0, chainProfit: 0, points: 1, prestige: 2 }] }
    const ranked = franchiseView(won, rich, DEFS, [], { rankUp: true })
    expect(ranked.rankChosen).toBe(true)
    expect(ranked.playTier).toBe(3)
  })

  it('the top bar badge names the tier played and, when lower, the tier reached', () => {
    const b = prestigeBadge({ ...won, prestige: 1 }, DEFS, 2)
    expect(b?.text).toBe('★ Bronze')
    expect(b?.note).toBe('(Silver reached)')
    expect(b?.tooltip).toContain('Silver reached')
    expect(prestigeBadge({ ...won, prestige: 2 }, DEFS, 2)?.note).toBeNull()
    const zero = prestigeBadge(won, DEFS, 2)
    expect(zero?.text).toBe('Tier 0')
    expect(zero?.note).toBe('(Silver reached)')
    expect(prestigeBadge(won, DEFS, 0)).toBeNull()
  })
})

describe('franchiseView prestige', () => {
  const base = { ...emptyMeta(), runsCompleted: 1, points: 100, history: [{ run: 1, seed: 'kitchen-line', days: 20, profit: 0, chainProfit: 0, points: 30 }] }

  it('describes the next tier: cost, unlocks, challenge and bonus', () => {
    const v = prestigeView(base, DEFS)
    expect(v).toMatchObject({
      currentText: 'Tier 0',
      nextText: 'Tier 1 · Bronze',
      costText: '40 points',
      challengeText: 'Branch rent +25%',
      bonusText: 'Franchise points +25%',
      patienceText: null,
      canRank: true,
      reason: null,
    })
    expect(v.unlocks).toEqual(['3rd house-rule slot'])
    expect(prestigeView({ ...base, prestige: 1 }, DEFS).unlocks).toEqual(['4th branch (opening fee $2,000.00)'])
  })

  it('the Gold row shows the patience change with an arrow and a sign; other tiers show none', () => {
    expect(prestigeView({ ...base, prestige: 2 }, DEFS).patienceText).toBe('▼ -20%')
    expect(prestigeView({ ...base, prestige: 1 }, DEFS).patienceText).toBeNull()
    expect(patienceText(0)).toBeNull()
    expect(patienceText(10)).toBe('▲ +10%')
  })

  it('explains why Rank up is disabled', () => {
    expect(prestigeView({ ...base, points: 31 }, DEFS).reason).toBe('Needs 9 more points')
    expect(prestigeView({ ...base, history: [] }, DEFS).reason).toBe('Finish a chain at tier 0 first')
    const top = prestigeView({ ...base, prestige: 3, history: [{ ...base.history[0], prestige: 3 }] }, DEFS)
    expect(top).toMatchObject({ nextText: 'Top tier reached', canRank: false, reason: 'Top tier reached', nextName: null, costText: '–' })
  })

  it('a chosen rank-up spends its cost before the picks and adds a rule slot and a confirm row', () => {
    const meta = { ...emptyMeta(), points: 40 }
    const plain = franchiseView(won, meta, DEFS, [])
    expect(plain.prestige.canRank).toBe(true)
    expect(plain.rankChosen).toBe(false)
    expect(plain.slotsText).toBe('0 / 2')
    const ranked = franchiseView(won, meta, DEFS, [], { rankUp: true })
    expect(ranked.rankChosen).toBe(true)
    expect(ranked.prestigeSpent).toBe(40)
    expect(ranked.spent).toBe(0)
    expect(ranked.left).toBe(plain.left - 40)
    expect(ranked.slotsText).toBe('0 / 3')
    expect(ranked.confirmRows.find((r) => r.label === 'Prestige')?.value).toBe('Rank up to Tier 1 · Bronze (40 points)')
    expect(plain.confirmRows.some((r) => r.label === 'Prestige')).toBe(false)
  })

  it('ignores a rank-up that is not possible and shows the prestige bonus row for a tier run', () => {
    const none = franchiseView(won, { ...emptyMeta(), points: 0 }, DEFS, [], { rankUp: true })
    expect(none.rankChosen).toBe(false)
    const tiered = { ...won, prestige: 1 }
    const v = franchiseView(tiered, emptyMeta(), DEFS, [])
    const row = v.rows.find((r) => r.id === 'prestige')
    expect(row?.label).toBe('Prestige bonus')
    expect(v.earned).toBe(franchisePoints(tiered, DEFS).total)
    expect(v.earned).toBeGreaterThan(fp)
    expect(franchiseView(won, emptyMeta(), DEFS, []).rows.some((r) => r.id === 'prestige')).toBe(false)
  })

  it('the top bar badge appears from tier 1 with the effects in its tooltip', () => {
    expect(prestigeBadge(won, DEFS)).toBeNull()
    const b = prestigeBadge({ ...won, prestige: 2 }, DEFS)
    expect(b?.text).toBe('★ Silver')
    expect(b?.tooltip).toContain('Branch rent +50%')
    expect(b?.tooltip).toContain('Up to 4 branches')
    expect(b?.tooltip).not.toContain('patience')
    expect(prestigeBadge({ ...won, prestige: 3 }, DEFS)?.tooltip).toContain('Customer patience -20%')
  })
})
