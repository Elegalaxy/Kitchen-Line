// Markup tests for the Franchise modal, its confirm dialog and the chain end screen (GAME_DESIGN 8.2).

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { DEFS } from '../content/index.ts'
import { emptyMeta } from '../sim/franchise.ts'
import EndScreen from './EndScreen.tsx'
import PrestigeConfirm from './PrestigeConfirm.tsx'
import FranchiseConfirm from './FranchiseConfirm.tsx'
import FranchiseModal from './FranchiseModal.tsx'
import { applyCheat, newGameState } from './store.ts'

const won = applyCheat(DEFS, newGameState(DEFS, 'friesSaladLine'), 'chainwon')
const noop = (): void => undefined

describe('franchise markup', () => {
  it('the modal shows points rows, perk cards and the primary button', () => {
    const html = renderToStaticMarkup(
      createElement(FranchiseModal, { state: won, meta: emptyMeta(), defs: DEFS, onClose: noop, onFranchise: () => ({ ok: true as const }) }),
    )
    expect(html).toContain('Sell chain and start run 2')
    expect(html).toContain('Chain built')
    expect(html).toContain('Seed money')
    expect(html).toContain('Level 0 / 3')
    expect(html).toContain('Recipe book')
    expect(html).toContain('Starter kitchen')
    expect(html).toContain('Saved kitchen')
    expect(html).toContain('<h2 id="franchise-title" class="sum-title" tabindex="-1">')
    expect(html).toContain('What resets')
    expect(html).toContain('What carries over')
    expect(html).toContain('Kitchen, money, goals and days of this run')
    expect(html).toContain('class="franchise-footer"')
    expect(html).toContain('Points left')
    expect(html).toContain('Tier 0 · no prestige')
  })

  it('the Play next run at radio group lists tiers 0 to the tier reached, marks the reached one and is hidden at tier 0', () => {
    const props = { state: won, defs: DEFS, onClose: noop, onFranchise: () => ({ ok: true as const }) }
    const html = renderToStaticMarkup(createElement(FranchiseModal, { ...props, meta: { ...emptyMeta(), prestige: 3 } }))
    expect(html).toContain('Play next run at')
    expect((html.match(/name="play-tier"/g) ?? []).length).toBe(4)
    expect((html.match(/aria-checked="true"[^>]*name="play-tier"/g) ?? []).length).toBe(1)
    expect(html).toContain('Tier 3 · Gold')
    expect(html).toContain('class="franchise-footer-tier">Tier 3 · Gold</span>')
    expect(html).toContain('<span class="branch-badge"> reached</span>')
    expect(html).toContain('▼ -20%')
    expect(renderToStaticMarkup(createElement(FranchiseModal, { ...props, meta: emptyMeta() }))).not.toContain('Play next run at')
  })

  it('the blueprint library: save choice with slots, and the start choice once the perk is owned', () => {
    const entry = { run: 1, kit: won.stallKit! }
    const props = { state: won, defs: DEFS, onClose: noop, onFranchise: () => ({ ok: true as const }) }
    const owned = { ...emptyMeta(), runsCompleted: 1, perks: { starterKit: 1 }, library: [entry, null, null] }
    const html = renderToStaticMarkup(createElement(FranchiseModal, { ...props, meta: owned }))
    expect(html).toContain("Save this run&#x27;s kitchen")
    expect(html).toContain('Slot 1')
    expect(html).toContain('Slot 3')
    expect(html).toContain('Don&#x27;t save')
    expect(html).toContain('Start run with')
    expect(html).toContain('None (start empty)')
    expect(html).toMatch(/Run 1, [a-z +]+, \d+ buildings, value \$/)
    // the perk is not owned: no start choice yet
    const notOwned = renderToStaticMarkup(createElement(FranchiseModal, { ...props, meta: { ...owned, perks: {} } }))
    expect(notOwned).not.toContain('Start run with')
    // a run that never upgraded has nothing to save
    const bare = structuredClone(won)
    delete bare.stallKit
    const none = renderToStaticMarkup(createElement(FranchiseModal, { ...props, state: bare, meta: owned }))
    expect(none).not.toContain('Save this run')
    expect(none).toContain('Start run with')
  })

  it('the confirm is an alertdialog with the kept text', () => {
    const rows = [{ label: 'Points left', value: '12' }]
    const html = renderToStaticMarkup(createElement(FranchiseConfirm, { run: 2, rows, error: null, onCancel: noop, onConfirm: noop }))
    expect(html).toContain('role="alertdialog"')
    expect(html).toContain('Your current game is replaced. Points, perks and recipe book are kept.')
    expect(html).toContain('<dt>Points left</dt><dd class="num">12</dd>')
  })

  it('the chain end screen makes Franchise out the primary action and keeps a quiet Keep playing', () => {
    const html = renderToStaticMarkup(
      createElement(EndScreen, { state: won, defs: DEFS, meta: emptyMeta(), onKeepPlaying: noop, onFranchise: noop }),
    )
    expect(html).toContain('Franchise out…')
    expect(html).toContain('Keep playing')
    expect(html.indexOf('Keep playing')).toBeLessThan(html.indexOf('Franchise out…'))
  })

  it('the Gold chain end screen shows the patience change with an arrow and a sign; Silver does not', () => {
    const gold = renderToStaticMarkup(createElement(EndScreen, { state: { ...won, prestige: 3 }, defs: DEFS, meta: emptyMeta(), onKeepPlaying: noop, onFranchise: noop }))
    expect(gold).toContain('Customer patience')
    expect(gold).toContain('▼ -20%')
    const silver = renderToStaticMarkup(createElement(EndScreen, { state: { ...won, prestige: 2 }, defs: DEFS, meta: emptyMeta(), onKeepPlaying: noop, onFranchise: noop }))
    expect(silver).not.toContain('Customer patience')
  })

  it('the rank-up confirm lists Gold customer patience as a key-value row', () => {
    const props = { tierText: 'Tier 3 · Gold', costText: '80 points', unlocks: [], challengeText: 'Branch rent +75%', bonusText: 'Franchise points +75%', onCancel: noop, onConfirm: noop }
    const gold = renderToStaticMarkup(createElement(PrestigeConfirm, { ...props, patienceText: '▼ -20%' }))
    expect(gold).toContain('<dt>Customer patience</dt><dd class="num stat-bad">▼ -20%</dd>')
    expect(renderToStaticMarkup(createElement(PrestigeConfirm, { ...props, patienceText: null }))).not.toContain('Customer patience')
  })

  it('the restaurant end screen is unchanged: no franchise preview', () => {
    const restaurant = applyCheat(DEFS, newGameState(DEFS, 'friesLine'), 'won')
    const html = renderToStaticMarkup(
      createElement(EndScreen, { state: restaurant, defs: DEFS, meta: emptyMeta(), onKeepPlaying: noop, onFranchise: noop }),
    )
    expect(html).not.toContain('Franchise')
    expect(html).toContain('Keep playing')
  })
})
