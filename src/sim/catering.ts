// Catering orders (GAME_DESIGN 6.5, restaurant tier only). On about one restaurant day in three the next day
// has one offer, for example "10 fries by 17:00". Which days, the dish and the amount are pure FNV-1a hashes of the
// seed and the day (`cateringOffer`): NO random stream, so the arrivals and reviews draws never change. The player
// accepts in the build phase (`setCatering`, called from commands.ts); accepting freezes the offer in
// `state.catering`. During service `stepCatering` (customers.ts, right after the walk-ins are matched, so walk-ins
// are served first) takes the oldest copies of the dish from the pass shelves until the amount is reached; each copy
// pays the reference price, a completed order pays a bonus once. At the due tick an unfilled order is missed and
// costs reputation (`pushRatings`). Catering money counts in sales and profit but not as served customers, so goal 5
// cannot be gamed. `closeCatering` (day.ts) closes the order at day end. Without an accepted order every function
// here returns at once and changes nothing.

import {
  CATERING_BONUS_PERCENT,
  CATERING_DAY_MODULUS,
  CATERING_DUE_TICK,
  CATERING_MISSED_STARS,
  CATERING_MISSED_WEIGHT,
  CATERING_PAY_PERCENT,
  CATERING_QTY_MAX,
  CATERING_QTY_MIN,
} from './constants.ts'
import { hashText } from './fnv.ts'
import { pushRatings } from './reviews.ts'
import { inSeason } from './season.ts'
import type { Defs, DishId, GameState, RejectReason } from './types.ts'

export type CateringOffer = {
  day: number
  dish: DishId
  qty: number
  dueTick: number
  /** Cents paid for each delivered copy. */
  pay: number
  /** Cents paid once when the order is complete. */
  bonus: number
}

/** Is `day` a catering day for this seed (ignoring tier and menu)? Pure. */
export function cateringDay(seed: string, day: number): boolean {
  return hashText(`${seed}|catering|${day}`) % CATERING_DAY_MODULUS === 0
}

/**
 * The catering offer for the day about to run (the state's day in the build phase), or null: not the restaurant tier,
 * not after the upgrade day, not a catering day, or no dish on the menu that is wanted this season (add-ons never count).
 * Pure; follows the menu, so it can change while the menu is edited.
 */
export function cateringOffer(state: GameState, defs: Defs): CateringOffer | null {
  if (state.tier !== 'restaurant') return null
  if (state.tierDay !== undefined && state.day <= state.tierDay) return null
  if (!cateringDay(state.seed, state.day)) return null
  const candidates: DishId[] = []
  for (const m of state.menu) {
    const def = defs.dishes[m.dish]
    if (def === undefined || def.addOn === true || !inSeason(state, defs, def)) continue
    candidates.push(m.dish)
  }
  if (candidates.length === 0) return null
  const dish = candidates[hashText(`${state.seed}|cateringDish|${state.day}`) % candidates.length]
  const span = CATERING_QTY_MAX - CATERING_QTY_MIN + 1
  const qty = CATERING_QTY_MIN + (hashText(`${state.seed}|cateringQty|${state.day}`) % span)
  const ref = defs.dishes[dish].refPrice
  return {
    day: state.day,
    dish,
    qty,
    dueTick: CATERING_DUE_TICK,
    pay: Math.round((ref * CATERING_PAY_PERCENT) / 100),
    bonus: Math.round((qty * ref * CATERING_BONUS_PERCENT) / 100),
  }
}

/**
 * Mutates `state` (commands.ts passes a clone): accept or cancel today's offer. Returns the reject reason, or null when
 * it went through. Build phase only; accepting with no offer is rejected; accepting twice changes nothing.
 */
export function setCatering(state: GameState, defs: Defs, accept: boolean): RejectReason | null {
  if (typeof accept !== 'boolean') return 'invalid command'
  if (state.phase !== 'build') return 'wrong phase'
  if (!accept) {
    delete state.catering
    return null
  }
  if (state.catering !== undefined) return null
  const offer = cateringOffer(state, defs)
  if (offer === null) return 'no catering offer'
  state.catering = { ...offer, delivered: 0, revenue: 0, status: 'open' }
  return null
}

/** Mutates `state`: the open order is missed (reputation); copies already delivered stay paid. */
function miss(state: GameState): void {
  const order = state.catering
  if (order === undefined) return
  order.status = 'missed'
  pushRatings(state, CATERING_MISSED_STARS, CATERING_MISSED_WEIGHT)
  state.events.push({ type: 'catering', tick: state.tick, what: 'missed', dish: order.dish, cents: 0 })
}

/** Mutates `state`: one tick of catering, after the walk-ins were matched (customers.ts). Returns at once without an open order. */
export function stepCatering(state: GameState): void {
  const order = state.catering
  if (order === undefined || order.status !== 'open') return
  if (state.dayTick >= order.dueTick) {
    miss(state)
    return
  }
  let taken = 0
  const ids = Object.keys(state.buildings)
    .map(Number)
    .sort((a, b) => a - b)
  for (const id of ids) {
    const b = state.buildings[id]
    if (b === undefined || b.kind !== 'pass') continue
    // The shelf is oldest first, so findIndex takes the oldest copy.
    while (order.delivered < order.qty) {
      const at = b.shelf.findIndex((item) => item.type === order.dish)
      if (at < 0) break
      b.shelf.splice(at, 1)
      order.delivered += 1
      taken += 1
    }
  }
  if (taken === 0) return
  const money = taken * order.pay
  state.money += money
  state.today.sales += money
  order.revenue += money
  state.events.push({ type: 'catering', tick: state.tick, what: 'delivered', dish: order.dish, cents: money })
  if (order.delivered >= order.qty) {
    order.status = 'done'
    state.money += order.bonus
    state.today.sales += order.bonus
    order.revenue += order.bonus
    state.events.push({ type: 'catering', tick: state.tick, what: 'done', dish: order.dish, cents: order.bonus })
  }
}

/**
 * Mutates `state`: at day end an order still open counts as missed, a summary goes into today's stats and the order is
 * removed. No order, no change.
 */
export function closeCatering(state: GameState): void {
  const order = state.catering
  if (order === undefined) return
  if (order.status === 'open') miss(state)
  state.today.catering = { dish: order.dish, qty: order.qty, delivered: order.delivered, done: order.status === 'done', revenue: order.revenue }
  delete state.catering
}
