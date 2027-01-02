// The regulars' view helpers: every status and summary row, the empty and full states, and nothing at the stall.

import { describe, expect, it } from 'vitest'
import { DEFS } from '../content/index.ts'
import { createGame } from '../sim/game.ts'
import type { GameState, Regular, RegularVisit } from '../sim/types.ts'
import { introNote } from './introNotes.ts'
import { favouriteOf, heartsText, nextRegularText, regularBadge, regularsView, regularSummaryRows, regularTips } from './regularsView.ts'
import { applyCheat } from './store.ts'

const mia: Regular = { id: 7, name: 'Mia', dish: 'fries', hearts: 3 }

function restaurant(extra: Partial<GameState> = {}): GameState {
  return { ...createGame(DEFS, 'view'), tier: 'restaurant', regulars: [mia], ...extra }
}

const visit = (over: Partial<RegularVisit>): RegularVisit => ({ id: 7, name: 'Mia', dish: 'fries', result: 'happy', stars: 5, tip: 300, hearts: 4, ...over })

const statusText = (s: GameState): string => {
  const status = regularsView(s, DEFS)!.cards[0].status
  return `${status.icon} ${status.text}`.trim()
}

describe('heartsText', () => {
  it('fills from the left', () => {
    expect(heartsText(3)).toBe('♥♥♥♡♡')
    expect(heartsText(0)).toBe('♡♡♡♡♡')
    expect(heartsText(5)).toBe('♥♥♥♥♥')
  })
})

describe('regularsView', () => {
  it('lists name, dish, hearts and the next tip', () => {
    const view = regularsView(restaurant(), DEFS)!
    expect([view.count, view.max]).toEqual([1, 5])
    expect(view.cards[0]).toMatchObject({ name: 'Mia', dish: 'Fries', hearts: 3, heartsText: '♥♥♥♡♡', nextTip: '$3.00' })
    expect(view.empty).toBeNull()
  })

  it('says in the build phase whether the visit will happen', () => {
    expect(statusText(restaurant())).toBe('✔ Visits today')
    expect(statusText(restaurant({ menu: [] }))).toBe('⚠ Not on the menu')
    expect(statusText(restaurant({ menu: [{ dish: 'fries', price: 400 }] }))).toBe('⚠ Too expensive, over $3.90')
  })

  it('follows the visit during service', () => {
    const service = (extra: Partial<GameState> = {}): GameState => restaurant({ phase: 'service', ...extra })
    const today = (row: Partial<RegularVisit>): GameState => {
      const s = service()
      s.today.regulars = [visit(row)]
      return s
    }
    expect(statusText(service())).toBe('Not here yet')
    const waiting = { id: 1, arriveTick: 0, prefs: ['fries'], budget: 390, patience: 300, dish: 'fries', price: 300, regular: 7 }
    expect(statusText(service({ waiting: [waiting] }))).toBe('Waiting')
    expect(statusText(today({}))).toBe('✔ Happy, 5★')
    expect(statusText(today({ result: 'unhappy', stars: 3 }))).toBe('Unhappy, 3★')
    expect(statusText(today({ result: 'lost', stars: undefined }))).toBe('⚠ Gave up')
    expect(statusText(today({ result: 'home', stars: undefined }))).toBe('⚠ Stayed home')
    const joined = service()
    joined.today.regularJoined = { id: 7, name: 'Mia', dish: 'fries' }
    expect(statusText(joined)).toBe('Visits from tomorrow')
  })

  it('shows how near the next one is, while there is room', () => {
    const s = restaurant({ menu: [{ dish: 'fries', price: 300 }, { dish: 'soup', price: 350 }] })
    expect(nextRegularText(s, DEFS)).toBeNull()
    s.lastDay = { ...s.today, fiveStar: { fries: 12, soup: 6 } }
    expect(nextRegularText(s, DEFS)).toBe('Next regular: Soup, 6 / 8 five-star plates yesterday')
    s.phase = 'summary'
    expect(nextRegularText(s, DEFS)).toContain('plates today')
    s.regulars = Array.from({ length: 5 }, (_, i) => ({ ...mia, id: i + 1, dish: `d${i}` }))
    expect(nextRegularText(s, DEFS)).toBeNull()
    expect(regularsView(s, DEFS)!.count).toBe(5)
  })

  it('says how to win the first one', () => {
    const view = regularsView(restaurant({ regulars: undefined }), DEFS)!
    expect(view.cards).toEqual([])
    expect(view.empty).toBe('Serve 8 five-star plates of one dish in a day to win its first regular.')
  })

  it('shows nothing at the stall', () => {
    const s = createGame(DEFS, 'view')
    s.lastDay = { ...s.today, fiveStar: { fries: 9 } }
    expect(regularsView(s, DEFS)).toBeNull()
    expect(nextRegularText(s, DEFS)).toBeNull()
    expect(favouriteOf(s, 'fries')).toBeNull()
    expect(regularSummaryRows(s.today, DEFS)).toEqual([])
    expect(regularTips(s.today)).toBe(0)
  })

  it('marks the favourite dish and its order', () => {
    expect(favouriteOf(restaurant(), 'fries')).toBe('Mia')
    expect(favouriteOf(restaurant(), 'salad')).toBeNull()
    expect(regularBadge({ regular: 7 }, [mia])).toBe('Mia')
    expect(regularBadge({}, [mia])).toBeNull()
  })
})

describe('regularSummaryRows', () => {
  it('words each result with the hearts before and after', () => {
    const rows = regularSummaryRows(
      {
        regulars: [
          visit({}),
          visit({ id: 8, tip: 500, hearts: 5 }),
          visit({ id: 9, result: 'unhappy', stars: 3, tip: 0, hearts: 2 }),
          visit({ id: 10, result: 'lost', stars: undefined, tip: 0, hearts: 2 }),
          visit({ id: 11, result: 'home', stars: undefined, tip: 0, hearts: 0 }),
        ],
        regularJoined: { id: 12, name: 'Leo', dish: 'soup' },
      },
      DEFS,
    )
    expect(rows.map((r) => r.text)).toEqual([
      '✔ Happy 5★, +$3.00 tip, ♥ 3 → 4',
      '✔ Happy 5★, +$5.00 tip, ♥ 5',
      'Unhappy 3★, ♥ 2',
      '⚠ Gave up, ♥ 3 → 2',
      '⚠ Stayed home, ♥ 1 → 0. Left for good',
      'New regular',
    ])
    expect([rows[0].label, rows[5].label]).toEqual(['Mia (Fries)', 'Leo (Soup)'])
    expect(regularTips({ regulars: [visit({}), visit({ tip: 500 })] })).toBe(800)
  })
})

describe('the restaurant note and the dev cheat', () => {
  it('explains regulars with the rules numbers', () => {
    const row = introNote(restaurant(), DEFS, [])!.rows.find((r) => r.label === 'Regulars')
    expect(row?.text).toContain('Serve 8 five-star plates')
    expect(row?.text).toContain('$5.00')
  })

  it('has three regulars with 1, 3 and 5 hearts, one of them off the menu', () => {
    const s = applyCheat(DEFS, createGame(DEFS, 'view'), 'regulars')
    expect(s.tier).toBe('restaurant')
    expect(s.regulars?.map((r) => r.hearts)).toEqual([1, 3, 5])
    expect(s.regulars?.some((r) => !s.menu.some((m) => m.dish === r.dish))).toBe(true)
  })
})
