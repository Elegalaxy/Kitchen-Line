// Economy (plan Step 11). Money is integer cents. Money only goes up through sales
// (`recordSale`); it goes down at the pantries (tick.ts) and on building purchases
// (commands.ts) and for the nightly rent and wages (overhead.ts). Profit for goals is sales minus ingredient
// cost, rent and wages; building and expansion spending is excluded (plan 2.5).

import type { Building, Customer, DayStats, Defs, DishId, GameState, LostReason } from './types.ts'

/** Cents the player gets for selling `b`: the full price of the variant it was bought as. */
export function refundOf(defs: Defs, b: Building): number {
  const def = defs.buildings[b.kind]
  if (b.kind === 'belt' && b.fast && def.fast !== undefined) return def.fast.cost
  if ((b.kind === 'fryer' || b.kind === 'stove' || b.kind === 'oven' || b.kind === 'assembler') && b.pro === true && def.pro !== undefined) return def.pro.cost
  return def.cost
}

/** A day's profit in cents: sales minus ingredient cost, rent and wages (both absent = 0). */
export function profitOf(stats: Pick<DayStats, 'sales' | 'ingredientCost' | 'rent' | 'wages'>): number {
  return stats.sales - stats.ingredientCost - (stats.rent ?? 0) - (stats.wages ?? 0)
}

function dishStats(stats: DayStats, dish: DishId): { served: number; lost: number; sales: number } {
  const existing = stats.byDish[dish]
  if (existing !== undefined) return existing
  const fresh = { served: 0, lost: 0, sales: 0 }
  stats.byDish[dish] = fresh
  return fresh
}

/**
 * Mutates `state`: a dish reached the customer who ordered it. Pays the menu price plus `bonus` cents
 * (Trendsetter, trend.ts) and records the wait.
 */
export function recordSale(state: GameState, customer: Customer, bonus = 0): void {
  const paid = customer.price + bonus
  const wait = state.tick - customer.arriveTick
  state.money += paid
  state.today.sales += paid
  state.today.served += 1
  state.today.waitTicksTotal += wait
  state.totals.served += 1
  const d = dishStats(state.today, customer.dish)
  d.served += 1
  d.sales += paid
  state.events.push({ type: 'served', tick: state.tick, id: customer.id, dish: customer.dish, price: paid, wait })
}

/**
 * Mutates `state`: a customer took a drink on top of their dish (GAME_DESIGN 6.2). The drink's price is paid and counted
 * in `sales` and in the optional add-on stats; it is not a served customer and not a dish sale (`byDish`, `served`).
 */
export function recordAddOn(state: GameState, dish: DishId, price: number): void {
  state.money += price
  state.today.sales += price
  state.today.addOnsSold = (state.today.addOnsSold ?? 0) + 1
  state.today.addOnRevenue = (state.today.addOnRevenue ?? 0) + price
  state.events.push({ type: 'addOnSold', tick: state.tick, dish, price })
}

/**
 * Mutates `state`: a customer left unserved. `dish` is the dish the loss is booked to in
 * `byDish`: the ordered dish for lost patience, the first-choice dish when nothing matched
 * or the queue was full. No money moves. The rating is written by the caller (reviews.ts).
 */
export function recordLoss(state: GameState, reason: LostReason, dish: DishId): void {
  if (reason === 'patience') state.today.lostPatience += 1
  else if (reason === 'noMatch') state.today.lostNoMatch += 1
  else state.today.lostFull += 1
  dishStats(state.today, dish).lost += 1
}

/** Mutates `state`: at day end everyone still waiting leaves unrated and uncounted (Q6). */
export function dropLeftovers(state: GameState): void {
  for (const c of state.waiting) {
    state.events.push({ type: 'customerLeft', tick: state.tick, id: c.id, reason: 'closing', dish: c.dish })
  }
  state.waiting = []
}
