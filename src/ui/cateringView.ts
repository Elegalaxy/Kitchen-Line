// View helpers for catering orders (GAME_DESIGN 6.5, restaurant tier only): the Menu tab card, the Orders-strip chip and
// the day-summary row. All pure, so they are unit-tested. The card shows the accepted order when there is one (its numbers are
// frozen) and otherwise today's offer, and only in the build phase; the chip needs an accepted order.

import { CATERING_MISSED_STARS, CATERING_MISSED_WEIGHT } from '../sim/constants.ts'
import { cateringOffer } from '../sim/catering.ts'
import type { Defs, DayStats, GameState } from '../sim/types.ts'
import { clockText } from './format.ts'

export type CateringCard = {
  name: string
  emoji: string
  qty: number
  /** Clock time the order is due, e.g. "17:19". */
  dueText: string
  /** Cents for each delivered copy. */
  pay: number
  /** Cents on completion. */
  bonus: number
  /** Everything the order pays when it is complete (copies plus bonus). */
  total: number
  /** What a missed order costs, in words. */
  missedText: string
  accepted: boolean
  delivered: number
  status: 'offered' | 'open' | 'done' | 'missed'
}

function starsText(n: number): string {
  return `${n} ${n === 1 ? 'star' : 'stars'}`
}

/** The "If missed" line: reputation only, no money is taken. */
export function missedText(): string {
  return `${starsText(CATERING_MISSED_STARS)}, counted ${CATERING_MISSED_WEIGHT} times`
}

/** The Menu card for the build phase, or null when there is no offer and no accepted order. */
export function cateringCard(state: GameState, defs: Defs): CateringCard | null {
  if (state.phase !== 'build') return null
  const order = state.catering
  const offer = order === undefined ? cateringOffer(state, defs) : order
  if (offer === null) return null
  const def = defs.dishes[offer.dish]
  return {
    name: def?.name ?? offer.dish,
    emoji: def?.emoji ?? '',
    qty: offer.qty,
    dueText: clockText(offer.dueTick),
    pay: offer.pay,
    bonus: offer.bonus,
    total: offer.qty * offer.pay + offer.bonus,
    missedText: missedText(),
    accepted: order !== undefined,
    delivered: order?.delivered ?? 0,
    status: order === undefined ? 'offered' : order.status,
  }
}

export type CateringChip = {
  /** Icon shown before the text for a finished order (never colour alone); empty while open. */
  icon: string
  text: string
  tone: 'open' | 'done' | 'missed'
}

/** The Orders-strip chip for an accepted order: "Catering 🍟 7/12, due 17:19", then "done" or "missed". Null without an order. */
export function cateringChip(state: Pick<GameState, 'catering'>, defs: Defs): CateringChip | null {
  const order = state.catering
  if (order === undefined) return null
  const emoji = defs.dishes[order.dish]?.emoji ?? ''
  const head = `Catering ${emoji} ${order.delivered}/${order.qty}`.replace('  ', ' ')
  if (order.status === 'done') return { icon: '✔', text: `${head}, done`, tone: 'done' }
  if (order.status === 'missed') return { icon: '✖', text: `${head}, missed`, tone: 'missed' }
  return { icon: '', text: `${head}, due ${clockText(order.dueTick)}`, tone: 'open' }
}

export type CateringSummaryRow = { text: string; cents: number }

/** The day-summary row, e.g. "12/12 Fries, done" and the money it brought; null on a day without an order. */
export function cateringSummaryRow(stats: Pick<DayStats, 'catering'>, defs: Defs): CateringSummaryRow | null {
  const c = stats.catering
  if (c === undefined) return null
  const name = defs.dishes[c.dish]?.name ?? c.dish
  return { text: `${c.delivered}/${c.qty} ${name}, ${c.done ? 'done' : 'missed'}`, cents: c.revenue }
}
