// House rules in the Franchise modal (GAME_DESIGN 8.2): the rule cards, the "Use in run" toggle and its
// reasons, the slots used, buying and switching on in the same visit, and franchising with the choice.

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { DEFS } from '../content/index.ts'
import { loadMeta, META_KEY } from '../persist/meta.ts'
import { SAVE_KEY, serializeSave } from '../persist/save.ts'
import { emptyMeta } from '../sim/franchise.ts'
import type { MetaState } from '../sim/types.ts'
import FranchiseModal from './FranchiseModal.tsx'
import { franchiseView } from './franchiseView.ts'
import type { StorageLike } from './persistence.ts'
import { createSession } from './session.ts'
import { applyCheat, newGameState } from './store.ts'

const won = applyCheat(DEFS, newGameState(DEFS, 'friesSaladLine'), 'chainwon')
const noop = (): void => undefined
const NOW = '2026-12-01T00:00:00.000Z'
const meta = (over: Partial<MetaState> = {}): MetaState => ({ ...emptyMeta(), ...over })
const rich = meta({ points: 100 })
const card = (view: ReturnType<typeof franchiseView>, id: string) => {
  const c = view.ruleCards.find((r) => r.id === id)
  if (c === undefined) throw new Error(`no card ${id}`)
  return c
}

describe('franchiseView house rules', () => {
  it('lists the five rules apart from the starting perks', () => {
    const view = franchiseView(won, emptyMeta(), DEFS, [])
    expect(view.cards.map((c) => c.id)).toEqual(['seedMoney', 'goodName', 'biggerStall', 'starterKit'])
    expect(view.ruleCards.map((c) => c.id)).toEqual(['coldRoom', 'nightShelf', 'supplier', 'trendsetter', 'pressPass'])
    expect(view.slotsText).toBe('0 / 2')
    expect(view.rulesSelected).toBeUndefined()
    expect(view.confirmRows.map((r) => r.label)).not.toContain('House rules on')
    for (const c of view.ruleCards) {
      expect([c.on, c.canToggle, c.toggleReason]).toEqual([false, false, 'Buy it first'])
      expect(c.nextEffect).not.toBe('')
    }
  })

  it('describes each level from the rule numbers', () => {
    const view = franchiseView(won, rich, DEFS, [])
    expect(card(view, 'coldRoom').nextEffect).toBe('Fresh produce and dishes last 50% longer, also before a full pass drops them')
    expect(card(franchiseView(won, rich, DEFS, ['coldRoom']), 'coldRoom').nextEffect).toBe('Fresh produce and dishes last 100% longer, also before a full pass drops them')
    expect(card(view, 'supplier').nextEffect).toBe('Ingredients cost 90% of base price in every season')
    expect(card(view, 'trendsetter').nextEffect).toBe("The day's trend dish sells for 20% extra")
    expect(card(view, 'pressPass').nextEffect).toBe('Critic waits 36 s instead of 24 s; a served critic counts 15x instead of 10x; a critic who leaves 4+ stars makes every sale pay +30% the next day')
  })

  it('a rule bought now is on at once, and a third needs a free slot', () => {
    const view = franchiseView(won, rich, DEFS, ['coldRoom', 'nightShelf', 'supplier'])
    expect(view.slotsText).toBe('2 / 2')
    expect(view.rulesSelected).toEqual(['coldRoom', 'nightShelf'])
    expect(card(view, 'supplier')).toMatchObject({ on: false, canToggle: false, toggleReason: 'Both slots in use: turn one off' })
    expect(card(view, 'coldRoom')).toMatchObject({ on: true, canToggle: true, toggleReason: null })
    expect(view.confirmRows.find((r) => r.label === 'House rules on')?.value).toBe('Cold room, Night shelf')
    expect(view.confirmRows.find((r) => r.label === 'Perks bought now')?.value).toContain('Fixed-price supplier level 1')
    const swapped = franchiseView(won, rich, DEFS, ['coldRoom', 'nightShelf', 'supplier'], { activeRules: ['supplier'] })
    expect(swapped.slotsText).toBe('1 / 2')
    expect(card(swapped, 'coldRoom')).toMatchObject({ on: false, canToggle: true })
  })

  it('starts from the stored choice and drops a rule whose purchase was undone', () => {
    const owned = meta({ perks: { coldRoom: 1, supplier: 1, pressPass: 1 }, activeRules: ['pressPass'] })
    expect(franchiseView(won, owned, DEFS, []).rulesSelected).toEqual(['pressPass'])
    expect(franchiseView(won, owned, DEFS, [], { activeRules: [] }).confirmRows.at(-1)).toEqual({ label: 'House rules on', value: 'None' })
    expect(franchiseView(won, rich, DEFS, [], { activeRules: ['supplier'] }).rulesSelected).toBeUndefined()
  })
})

describe('Franchise modal markup', () => {
  const html = (m: MetaState): string =>
    renderToStaticMarkup(createElement(FranchiseModal, { state: won, meta: m, defs: DEFS, onClose: noop, onFranchise: () => ({ ok: true as const }) }))

  it('shows the section, the slots row and a pressed toggle for an owned rule', () => {
    const out = html(meta({ perks: { supplier: 1 } }))
    expect(out).toContain('House rules')
    expect(out).toContain('What resets')
    expect(out).toContain('What carries over')
    expect(out).toContain('class="franchise-footer"')
    expect(out).toContain('<dt>Rule slots</dt><dd class="num">1 / 2</dd>')
    expect(out).toMatch(/aria-pressed="true" aria-label="Use Fixed-price supplier in run 2"/)
    expect(out).toMatch(/aria-pressed="false" aria-label="Use Cold room in run 2" aria-describedby="rule-reason-coldRoom" disabled=""/)
    expect(out).toContain('Buy it first')
  })
})

describe('session franchiseOut with house rules', () => {
  const storage = (): StorageLike & { data: Map<string, string> } => {
    const data = new Map([[SAVE_KEY, serializeSave(won, NOW)]])
    return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) }
  }
  const session = (s: StorageLike) => createSession(DEFS, { storage: s, dev: null, now: () => NOW, attachPage: () => () => undefined })

  it('stores the choice and starts the run with the rules', () => {
    const s = storage()
    const game = session(s)
    const out = game.franchiseOut(['supplier', 'pressPass'], { activeRules: ['pressPass'] })
    expect(out).toEqual({ ok: true })
    expect(game.store.getState().rules).toEqual({ pressPass: 1 })
    const saved = loadMeta(s.data.get(META_KEY) ?? '')
    expect(saved.ok && saved.meta.activeRules).toEqual(['pressPass'])
  })

  it('refuses a rule that is not owned and keeps the chain', () => {
    const game = session(storage())
    expect(game.franchiseOut([], { activeRules: ['supplier'] }).ok).toBe(false)
    expect(game.store.getState().chainWon).toBe(true)
  })
})
