// Customers (plan Step 11). Per service tick, `stepCustomers` runs three parts in this
// order (the order and the draw order below are deliberate and change run hashes):
//   1. Patience: every waiting customer with `tick - arriveTick >= patience` leaves as
//      `lostPatience` (waiting order, no random draws).
//   2. Arrival (not in the closing phase): ONE `arrivals` float per tick, compared with the
//      per-tick chance (1 / gap x reputation factor x tier factor; gap 150 quiet, 50 rush).
//      Only on an arrival are more draws made, always in this order and never skipped
//      whatever the menu is: taste count (2..3, capped by how many dishes exist), then one
//      weighted pick per liked dish without repeats (weights = dish popularity, dishes in
//      defs order), then budget percent (90..140), then patience (300..600). After the draws
//      the customer chooses the first liked dish that is on the menu at price <= budget;
//      none -> lostNoMatch; waiting full and no copy of the dish free on a shelf -> lostFull;
//      otherwise they join `waiting` (with a free copy, part 3 serves them in the same tick).
//   3. Matching: each dish on the pass shelf (oldest first) goes to the oldest waiting
//      customer who ordered exactly that dish (a sale, economy.ts). Unmatched dishes stay.
//      Drinks pack: a served customer (not a critic) may then take the first menu drink waiting on the shelf of any pass
//      (the pass they were served at first), and after it the first menu side the same way (`offerAddOn`): a pure hash
//      decides, with no random draw, so arrivals and reviews are untouched.
// 4. Catering (catering.ts, an accepted order only): the copies the walk-ins left behind on the shelves fill the order,
//    so walk-ins are served first. It also runs when nobody waits and draws nothing.
// The taste pool leaves out dishes of a higher tier and tiered dishes not unlocked (no `requiresTier` = always in).
// At the restaurant tier the day's trending dish (trend.ts) has double taste weight; the draw count is unchanged.
// With the Press pass house rule a critic's 4+ star visit makes the next day's sales pay extra (rules.ts `writeUpPay`).
// With the Trendsetter house rule its sales pay a bonus (trend.ts); the choice and the rating use the menu price.
// Seasons (season.ts, restaurant tier): a seasonal dish is in the pool only in its season, and the season scales the
// taste weight (popularity x percent / 100). The weights are floats; still one draw per liked dish, same order.
// A food critic (critic.ts, restaurant tier, some days) joins `waiting` at a hash-chosen dinner-rush tick, after the
// arrivals step, with no random draw; matching serves a critic before others who ordered the same dish.
// Regulars (regulars.ts, restaurant tier) arrive after the critic at hash-chosen ticks, with no random draw and no
// queue cap; they have no priority at the pass. Their visit result and tip, and the 5-star plates that win one, are
// booked here.
// Restaurant upgrades (upgrades.ts) scale the arrival chance, budget and patience and add waiting places.
// Within a tick this runs after the buildings update (so a dish pushed onto the shelf this
// tick can be sold this tick) and before `tick` and `dayTick` advance. At day end,
// leftover customers are dropped without a rating or a loss (`dropLeftovers`, economy.ts, Q6).
// Each sale or loss then writes a rating and a review (reviews.ts) on the `reviews` stream,
// which never feeds back into the `arrivals` draws (only the reputation it changes does).

import {
  ARRIVAL_GAP_QUIET,
  ARRIVAL_GAP_RUSH,
  BUDGET_PERCENT_MAX,
  BUDGET_PERCENT_MIN,
  ADDON_PERCENT,
  DESSERT_PERCENT,
  DEFAULT_REPUTATION,
  PATIENCE_MAX,
  PATIENCE_MIN,
  PREFS_MAX,
  PREFS_MIN,
  REPUTATION_FACTOR_BASE,
  REPUTATION_FACTOR_PER_STAR,
  TIER_ARRIVAL_FACTOR,
  TREND_WEIGHT_FACTOR,
  TIER_RANK,
} from './constants.ts'
import { stepCatering } from './catering.ts'
import { phaseAt } from './day.ts'
import { tipFor } from './dining.ts'
import { recordAddOn, recordLoss, recordSale } from './economy.ts'
import { hashText } from './fnv.ts'
import { addOnGroup } from './menu.ts'
import type { AddOnGroup } from './menu.ts'
import { noteFiveStar, regularLost, regularServed, stepRegulars } from './regulars.ts'
import { rateLost, rateServed, submitRating } from './reviews.ts'
import { nextFloat, nextInt, pickWeighted } from './rng.ts'
import { writeUpPay } from './rules.ts'
import { inSeason, tastePercent } from './season.ts'
import { criticArrivalTick, criticDish, isCriticDay, makeCritic } from './critic.ts'
import { currentTrend, trendBonus } from './trend.ts'
import type { Building, Customer, Defs, DishId, GameState, Weighted } from './types.ts'
import { patienceDeltaOf } from './prestige.ts'
import { scalePercent, upgradeEffects, waitingCap } from './upgrades.ts'

/** Reputation: the mean of the stored ratings (seeded with 10 virtual 3s). */
export function reputationOf(state: Pick<GameState, 'ratings'>): number {
  const n = state.ratings.length
  if (n === 0) return DEFAULT_REPUTATION
  let sum = 0
  for (const r of state.ratings) sum += r
  return sum / n
}

/** Per-tick arrival chance for the part of the day at `dayTick` (0 while closing). */
export function arrivalChance(state: Pick<GameState, 'dayTick' | 'ratings' | 'tier' | 'upgrades'>, defs: Defs): number {
  const phase = phaseAt(state.dayTick)
  if (phase === 'closing') return 0
  const gap = phase === 'lunchRush' || phase === 'dinnerRush' ? ARRIVAL_GAP_RUSH : ARRIVAL_GAP_QUIET
  const repFactor = Math.max(0, REPUTATION_FACTOR_BASE + REPUTATION_FACTOR_PER_STAR * reputationOf(state))
  const base = (1 / gap) * repFactor * TIER_ARRIVAL_FACTOR[state.tier]
  const percent = upgradeEffects(state, defs).arrivalPercent
  return percent === 0 ? base : (base * (100 + percent)) / 100
}

/** Draw taste, budget and patience for a new customer (the draw order is in the file header). */
function drawCustomer(state: GameState, defs: Defs): Customer | null {
  const stream = state.rng.arrivals
  // Taste pool (GAME_DESIGN 6.2): dishes of the current tier or lower; a dish that names a tier must also be unlocked.
  // A seasonal dish is in the pool only in its own season (season.ts).
  const dishes = Object.values(defs.dishes).filter(
    (d) =>
      d.addOn !== true &&
      (d.requiresTier === undefined || (TIER_RANK[d.requiresTier] <= TIER_RANK[state.tier] && state.unlocked.includes(d.id))) &&
      inSeason(state, defs, d),
  )
  if (dishes.length === 0) return null
  const count = Math.min(nextInt(stream, PREFS_MIN, PREFS_MAX), dishes.length)
  // Restaurant trend (trend.ts): the dish in demand has a bigger taste weight. Same number of draws.
  const trend = currentTrend(state, defs)
  const pool: Weighted<DishId>[] = dishes.map((d) => ({
    value: d.id,
    weight: ((d.popularity * tastePercent(state, defs, d.id)) / 100) * (d.id === trend ? TREND_WEIGHT_FACTOR : 1),
  }))
  const prefs: DishId[] = []
  for (let i = 0; i < count; i += 1) {
    const pick = pickWeighted(stream, pool)
    prefs.push(pick)
    const at = pool.findIndex((e) => e.value === pick)
    pool.splice(at, 1)
  }
  const percent = nextInt(stream, BUDGET_PERCENT_MIN, BUDGET_PERCENT_MAX)
  const patience = nextInt(stream, PATIENCE_MIN, PATIENCE_MAX)
  const firstRef = defs.dishes[prefs[0]]?.refPrice ?? 0
  // Upgrade effects scale the drawn values AFTER the draws, so the draw order is the same with and without them.
  const effects = upgradeEffects(state, defs)
  return {
    id: state.tick,
    arriveTick: state.tick,
    prefs,
    budget: scalePercent(Math.round((firstRef * percent) / 100), effects.budgetPercent),
    // The tier's patience change (Gold, 8.2) stacks with the upgrades; critics keep their own patience.
    patience: scalePercent(patience, effects.patiencePercent + patienceDeltaOf(state, defs)),
    dish: prefs[0],
    price: 0,
  }
}

/** True when the pass shelves hold more copies of `dish` than customers already waiting for it. */
function hasReadyCopy(state: GameState, dish: DishId): boolean {
  let spare = 0
  for (const b of Object.values(state.buildings)) {
    if (b.kind === 'pass') spare += b.shelf.filter((item) => item.type === dish).length
  }
  return spare > state.waiting.filter((c) => c.dish === dish).length
}

/** Mutates `state`: maybe one customer arrives this tick and chooses (or is lost). */
export function stepArrivals(state: GameState, defs: Defs): void {
  const chance = arrivalChance(state, defs)
  if (chance <= 0) return
  if (!(nextFloat(state.rng.arrivals) < chance)) return
  const c = drawCustomer(state, defs)
  if (c === null) return
  state.today.customers += 1
  const first = c.prefs[0]
  let choice: { dish: DishId; price: number } | null = null
  for (const pref of c.prefs) {
    const entry = state.menu.find((m) => m.dish === pref && m.price <= c.budget)
    if (entry !== undefined) {
      choice = entry
      break
    }
  }
  if (choice === null) {
    recordLoss(state, 'noMatch', first)
    // For the day summary: the customer had a backup on the menu but could not pay for it.
    const listed = c.prefs.filter((pref) => state.menu.some((m) => m.dish === pref))
    if (listed.length > 0 && !listed.includes(first)) state.today.lostBackup = (state.today.lostBackup ?? 0) + 1
    submitRating(state, defs, c, rateLost('noMatch'))
    state.events.push({ type: 'customerLeft', tick: state.tick, id: c.id, reason: 'noMatch', dish: null })
    return
  }
  if (state.waiting.length >= waitingCap(state, defs) && !hasReadyCopy(state, choice.dish)) {
    recordLoss(state, 'full', first)
    submitRating(state, defs, c, rateLost('full'))
    state.events.push({ type: 'customerLeft', tick: state.tick, id: c.id, reason: 'full', dish: choice.dish })
    return
  }
  c.dish = choice.dish
  c.price = choice.price
  state.waiting.push(c)
  state.events.push({ type: 'customerArrived', tick: state.tick, id: c.id, prefs: c.prefs, dish: c.dish, price: c.price })
}

/** Mutates `state`: on a critic day the critic arrives at their tick (no random draw; ignores the queue cap). */
function stepCritic(state: GameState, defs: Defs): void {
  if (state.tier !== 'restaurant' || state.dayTick !== criticArrivalTick(state.seed, state.day)) return
  if (!isCriticDay(state)) return
  const dish = criticDish(state, defs)
  state.today.customers += 1
  if (dish === null) {
    // Empty menu: the critic leaves at once. No dish to book the loss to, so only the day counter moves.
    const c = makeCritic(state, defs, '')
    state.today.lostNoMatch += 1
    submitRating(state, defs, c, rateLost('noMatch'))
    state.events.push({ type: 'customerLeft', tick: state.tick, id: c.id, reason: 'noMatch', dish: null })
    return
  }
  const c = makeCritic(state, defs, dish)
  state.waiting.push(c)
  state.events.push({ type: 'customerArrived', tick: state.tick, id: c.id, prefs: c.prefs, dish: c.dish, price: c.price, critic: true })
}

/** Mutates `state`: customers whose patience has run out leave (lostPatience). */
function expirePatience(state: GameState, defs: Defs): void {
  if (state.waiting.length === 0) return
  const staying: Customer[] = []
  for (const c of state.waiting) {
    if (state.tick - c.arriveTick >= c.patience) {
      regularLost(state, c)
      recordLoss(state, 'patience', c.dish)
      submitRating(state, defs, c, rateLost('patience'))
      state.events.push({ type: 'customerLeft', tick: state.tick, id: c.id, reason: 'patience', dish: c.dish })
    } else {
      staying.push(c)
    }
  }
  state.waiting = staying
}

/** True when the add-on `dish` is taken by customer `id` on `day`: a pure FNV hash, no random draw (GAME_DESIGN 6.2). */
export function takesAddOn(seed: string, dish: DishId, day: number, id: number, percent = ADDON_PERCENT): boolean {
  return hashText(`${seed}|addon|${dish}|${day}|${id}`) % 100 < percent
}

/**
 * Mutates `state`: offer `customer` the first drink, side or dessert (`group`) on the menu that waits on a shelf of
 * `passes`. They take it when the hash allows and the `left` cents of their budget cover the menu price; it then leaves that
 * shelf and is paid. Returns the cents spent.
 */
function offerOne(state: GameState, defs: Defs, passes: Extract<Building, { kind: 'pass' }>[], customer: Customer, group: AddOnGroup, left: number): number {
  for (const entry of state.menu) {
    const def = defs.dishes[entry.dish]
    if (def?.addOn !== true || addOnGroup(def) !== group) continue
    const pass = passes.find((p) => p.shelf.some((item) => item.type === entry.dish))
    if (pass === undefined) continue
    // The first one on the menu that is on a shelf is the one offered.
    if (!takesAddOn(state.seed, entry.dish, state.day, customer.id, group === 'dessert' ? DESSERT_PERCENT : ADDON_PERCENT) || left < entry.price) return 0
    pass.shelf.splice(pass.shelf.findIndex((item) => item.type === entry.dish), 1)
    recordAddOn(state, entry.dish, entry.price)
    return entry.price
  }
  return 0
}

/**
 * Mutates `state`: the served `customer` is offered one drink, then one side, then one dessert (GAME_DESIGN 6.2), from the pass they were
 * served at first, then the others in building id order. Each must fit in the budget left after the dish and what came before it.
 */
function offerAddOn(state: GameState, defs: Defs, served: Extract<Building, { kind: 'pass' }>, customer: Customer): void {
  if (customer.critic === true) return
  const passes = [served]
  for (const id of Object.keys(state.buildings).map(Number).sort((a, b) => a - b)) {
    const b = state.buildings[id]
    if (b !== undefined && b.kind === 'pass' && b !== served) passes.push(b)
  }
  const left = customer.budget - customer.price
  const drink = offerOne(state, defs, passes, customer, 'drink', left)
  const side = offerOne(state, defs, passes, customer, 'side', left - drink)
  offerOne(state, defs, passes, customer, 'dessert', left - drink - side)
}

/** Mutates `state`: sell shelf dishes to the oldest waiting customer who ordered exactly that dish. */
function matchShelf(state: GameState, defs: Defs): void {
  if (state.waiting.length === 0) return
  const ids = Object.keys(state.buildings)
    .map(Number)
    .sort((a, b) => a - b)
  for (const id of ids) {
    const b = state.buildings[id]
    if (b === undefined || b.kind !== 'pass') continue
    const kept: typeof b.shelf = []
    const served: Customer[] = []
    for (const item of b.shelf) {
      const critic = state.waiting.findIndex((c) => c.critic === true && c.dish === item.type)
      const at = critic >= 0 ? critic : state.waiting.findIndex((c) => c.dish === item.type)
      if (at < 0) {
        kept.push(item)
        continue
      }
      const [customer] = state.waiting.splice(at, 1)
      const rating = rateServed(customer, state.tick - customer.arriveTick)
      const tip = tipFor(state, defs, customer, rating.stars) // GAME_DESIGN 6.7: served tables
      noteFiveStar(state, defs, customer, rating.stars)
      const regularTip = regularServed(state, customer, rating.stars) // GAME_DESIGN 6.8; kept apart from `today.tips`
      recordSale(state, customer, trendBonus(state, defs, customer.dish, customer.price) + writeUpPay(state, defs, customer.price) + tip + regularTip)
      if (tip > 0) state.today.tips = (state.today.tips ?? 0) + tip
      submitRating(state, defs, customer, rating)
      served.push(customer)
    }
    b.shelf = kept
    for (const customer of served) offerAddOn(state, defs, b, customer)
  }
}

/** Mutates `state`: one tick of customer logic (header comment has the order). */
export function stepCustomers(state: GameState, defs: Defs): void {
  expirePatience(state, defs)
  stepArrivals(state, defs)
  stepCritic(state, defs)
  stepRegulars(state, defs)
  matchShelf(state, defs)
  stepCatering(state)
}
