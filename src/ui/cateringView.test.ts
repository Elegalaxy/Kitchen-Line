// Tests for the catering view helpers (GAME_DESIGN 6.5): the card, the strip chip and the summary row.

import { describe, expect, it } from 'vitest'
import { cateringDay } from '../sim/catering.ts'
import { createGame } from '../sim/game.ts'
import type { Defs, GameState } from '../sim/types.ts'
import { DEFS } from '../content/index.ts'
import { cateringCard, cateringChip, cateringSummaryRow, missedText } from './cateringView.ts'

const defs: Defs = DEFS

function restaurantOnOfferDay(): GameState {
  const s = createGame(defs, 'view-seed')
  s.tier = 'restaurant'
  s.tierDay = 1
  s.phase = 'build'
  s.menu = [{ dish: 'fries', price: 300 }]
  let day = 2
  while (!cateringDay(s.seed, day)) day += 1
  s.day = day
  return s
}

describe('cateringCard', () => {
  it('shows the offer with its numbers in the build phase, not accepted', () => {
    const s = restaurantOnOfferDay()
    const card = cateringCard(s, defs)
    expect(card).not.toBeNull()
    expect(card?.name).toBe('Fries')
    expect(card?.accepted).toBe(false)
    expect(card?.status).toBe('offered')
    expect(card?.dueText).toBe('17:19')
    expect(card?.total).toBe((card?.qty ?? 0) * (card?.pay ?? 0) + (card?.bonus ?? 0))
    expect(card?.missedText).toBe(missedText())
    expect(card?.missedText).toBe('1 star, counted 3 times')
  })

  it('shows the frozen accepted order, and nothing outside the build phase or without an offer', () => {
    const s = restaurantOnOfferDay()
    s.catering = { day: s.day, dish: 'fries', qty: 7, delivered: 2, dueTick: 1380, pay: 300, bonus: 1000, revenue: 600, status: 'open' }
    const card = cateringCard(s, defs)
    expect(card?.accepted).toBe(true)
    expect(card?.qty).toBe(7)
    expect(card?.delivered).toBe(2)
    s.phase = 'service'
    expect(cateringCard(s, defs)).toBeNull()
    const none = restaurantOnOfferDay()
    none.menu = []
    expect(cateringCard(none, defs)).toBeNull()
    none.tier = 'stall'
    expect(cateringCard(none, defs)).toBeNull()
  })
})

describe('cateringChip', () => {
  it('has no chip without an order, then open, done and missed with an icon for the finished ones', () => {
    const s = restaurantOnOfferDay()
    expect(cateringChip(s, defs)).toBeNull()
    s.catering = { day: s.day, dish: 'fries', qty: 12, delivered: 7, dueTick: 1380, pay: 300, bonus: 1800, revenue: 2100, status: 'open' }
    expect(cateringChip(s, defs)).toEqual({ icon: '', text: 'Catering 🍟 7/12, due 17:19', tone: 'open' })
    s.catering.status = 'done'
    s.catering.delivered = 12
    expect(cateringChip(s, defs)).toEqual({ icon: '✔', text: 'Catering 🍟 12/12, done', tone: 'done' })
    s.catering.status = 'missed'
    s.catering.delivered = 7
    expect(cateringChip(s, defs)).toEqual({ icon: '✖', text: 'Catering 🍟 7/12, missed', tone: 'missed' })
  })
})

describe('cateringSummaryRow', () => {
  it('is null on a day without an order and shows count, dish, result and money otherwise', () => {
    expect(cateringSummaryRow({}, defs)).toBeNull()
    expect(cateringSummaryRow({ catering: { dish: 'fries', qty: 12, delivered: 12, done: true, revenue: 5400 } }, defs)).toEqual({
      text: '12/12 Fries, done',
      cents: 5400,
    })
    expect(cateringSummaryRow({ catering: { dish: 'fries', qty: 12, delivered: 5, done: false, revenue: 1500 } }, defs)?.text).toBe('5/12 Fries, missed')
  })
})
