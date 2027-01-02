// Regulars (GAME_DESIGN 6.8, restaurant tier only). A dish served well enough wins a regular: a named customer who
// comes every day for that one dish. State is `GameState.regulars`, absent while there are none.
//   Joining (day end, at most one a night): the menu dish with the most 5-star plates from ordinary customers today
//     (at least REGULAR_JOIN_FIVE_STARS, ties to menu order) that has no regular yet. Critics, regulars, add-ons and
//     seasonal dishes never count. No chance roll.
//   Visiting (every later day): at a tick picked by a hash of seed, id and day, with NO random draw. Dish off the
//     menu or priced above budget: "home", -1 heart, not a customer. Otherwise the regular joins `waiting`,
//     ignoring the queue cap, with no priority at the pass. 4+ stars: "happy", +1 heart and a tip of
//     REGULAR_TIP_PER_HEART per heart held before the visit. Fewer: "unhappy", no change. Patience out: "lost", -1.
//   Day end: the streak counts a day when there were REGULAR_STREAK_MIN regulars and all had a happy visit; regulars
//     at 0 hearts leave; then at most one joins.
// This module must not import customers.ts (customers.ts imports it).

import {
  REGULAR_ARRIVE_FROM,
  REGULAR_ARRIVE_SPAN,
  REGULAR_BUDGET_PERCENT,
  REGULAR_HAPPY_STARS,
  REGULAR_ID_OFFSET,
  REGULAR_JOIN_FIVE_STARS,
  REGULAR_MAX,
  REGULAR_MAX_HEARTS,
  REGULAR_PATIENCE,
  REGULAR_START_HEARTS,
  REGULAR_STREAK_MIN,
  REGULAR_TIP_PER_HEART,
} from './constants.ts'
import { hashText } from './fnv.ts'
import { patienceDeltaOf } from './prestige.ts'
import { scalePercent, upgradeEffects } from './upgrades.ts'
import type { Customer, DayStats, Defs, DishId, GameState, Regular, RegularVisit } from './types.ts'

/** Pure: the `dayTick` regular `id` arrives on `day`. */
export function regularArrivalTick(seed: string, id: number, day: number): number {
  return REGULAR_ARRIVE_FROM + (hashText(`${seed}|regular|${id}|${day}`) % REGULAR_ARRIVE_SPAN)
}

/** The most a regular pays for `dish`, cents: 130% of reference, then the budget upgrades. */
export function regularBudget(state: Pick<GameState, 'upgrades'>, defs: Defs, dish: DishId): number {
  const ref = defs.dishes[dish]?.refPrice ?? 0
  return scalePercent(Math.round((ref * REGULAR_BUDGET_PERCENT) / 100), upgradeEffects(state, defs).budgetPercent)
}

/** Why `regular` would stay home with the menu as it is, or null. */
export function regularProblem(state: Pick<GameState, 'menu' | 'upgrades'>, defs: Defs, regular: Pick<Regular, 'dish'>): 'offMenu' | 'tooDear' | null {
  const entry = state.menu.find((m) => m.dish === regular.dish)
  if (entry === undefined) return 'offMenu'
  return entry.price > regularBudget(state, defs, regular.dish) ? 'tooDear' : null
}

function writeVisit(state: GameState, row: RegularVisit): void {
  state.today.regulars = [...(state.today.regulars ?? []), row]
}

/** Mutates `regular`: change the hearts, kept within 0 to REGULAR_MAX_HEARTS. */
function changeHearts(regular: Regular, by: number): void {
  regular.hearts = Math.max(0, Math.min(REGULAR_MAX_HEARTS, regular.hearts + by))
}

/** Mutates `state`: the regulars due this tick arrive, or stay home. */
export function stepRegulars(state: GameState, defs: Defs): void {
  if (state.tier !== 'restaurant' || state.regulars === undefined) return
  for (const r of state.regulars) {
    if (state.dayTick !== regularArrivalTick(state.seed, r.id, state.day)) continue
    const entry = state.menu.find((m) => m.dish === r.dish)
    if (entry === undefined || regularProblem(state, defs, r) !== null) {
      changeHearts(r, -1)
      writeVisit(state, { id: r.id, name: r.name, dish: r.dish, result: 'home', tip: 0, hearts: r.hearts })
      continue
    }
    const c: Customer = {
      id: REGULAR_ID_OFFSET + r.id,
      arriveTick: state.tick,
      prefs: [r.dish],
      budget: regularBudget(state, defs, r.dish),
      patience: scalePercent(REGULAR_PATIENCE, upgradeEffects(state, defs).patiencePercent + patienceDeltaOf(state, defs)),
      dish: r.dish,
      price: entry.price,
      regular: r.id,
    }
    state.today.customers += 1
    state.waiting.push(c)
    state.events.push({ type: 'customerArrived', tick: state.tick, id: c.id, prefs: c.prefs, dish: c.dish, price: c.price })
  }
}

/** Mutates `state`: count a 5-star plate toward winning a regular. */
export function noteFiveStar(state: GameState, defs: Defs, customer: Customer, stars: number): void {
  if (state.tier !== 'restaurant' || stars !== 5 || customer.critic === true || customer.regular !== undefined) return
  if (defs.dishes[customer.dish]?.season !== undefined) return
  const plates = state.today.fiveStar ?? {}
  plates[customer.dish] = (plates[customer.dish] ?? 0) + 1
  state.today.fiveStar = plates
}

function regularOf(state: GameState, customer: Customer): Regular | undefined {
  return customer.regular === undefined ? undefined : state.regulars?.find((r) => r.id === customer.regular)
}

/** Mutates `state`: a regular was served. Returns the tip in cents; 0 for anyone else. */
export function regularServed(state: GameState, customer: Customer, stars: number): number {
  const r = regularOf(state, customer)
  if (r === undefined) return 0
  const happy = stars >= REGULAR_HAPPY_STARS
  const tip = happy ? REGULAR_TIP_PER_HEART * r.hearts : 0
  if (happy) changeHearts(r, 1)
  writeVisit(state, { id: r.id, name: r.name, dish: r.dish, result: happy ? 'happy' : 'unhappy', stars, tip, hearts: r.hearts })
  return tip
}

/** Mutates `state`: a regular ran out of patience. Does nothing for anyone else. */
export function regularLost(state: GameState, customer: Customer): void {
  const r = regularOf(state, customer)
  if (r === undefined) return
  changeHearts(r, -1)
  writeVisit(state, { id: r.id, name: r.name, dish: r.dish, result: 'lost', tip: 0, hearts: r.hearts })
}

/**
 * The menu dish without a regular that had the most 5-star plates on `day` (ties: menu order), however few; null
 * when none had one. The caller applies the REGULAR_JOIN_FIVE_STARS threshold.
 */
export function joinCandidate(
  state: Pick<GameState, 'menu' | 'regulars'>,
  defs: Defs,
  day: Pick<DayStats, 'fiveStar'> | null,
): { dish: DishId; plates: number } | null {
  let best: { dish: DishId; plates: number } | null = null
  for (const m of state.menu) {
    const def = defs.dishes[m.dish]
    if (def === undefined || def.addOn === true || def.season !== undefined) continue
    if (state.regulars?.some((r) => r.dish === m.dish) === true) continue
    const plates = day?.fiveStar?.[m.dish] ?? 0
    if (plates > (best?.plates ?? 0)) best = { dish: m.dish, plates }
  }
  return best
}

/** The first free name from a hash-chosen start, stepping by the regular's id. */
function nameFor(state: GameState, defs: Defs, id: number): string {
  const names = defs.regularNames ?? []
  const used = new Set((state.regulars ?? []).map((r) => r.name))
  const start = hashText(`${state.seed}|regularName`) + id
  for (let i = 0; i < names.length; i += 1) {
    const name = names[(start + i) % names.length]
    if (!used.has(name)) return name
  }
  return `Regular ${id}`
}

/** Mutates `state`: day end. Streak from today's visits, then leavers, then at most one new regular. */
export function closeRegulars(state: GameState, defs: Defs): void {
  if (state.tier !== 'restaurant') return
  const before = state.regulars ?? []
  const happy = (id: number): boolean => state.today.regulars?.some((v) => v.id === id && v.result === 'happy') === true
  if (before.length >= REGULAR_STREAK_MIN && before.every((r) => happy(r.id))) {
    state.today.regularStreak = (state.lastDay?.regularStreak ?? 0) + 1
  }
  const staying = before.filter((r) => r.hearts > 0)
  state.regulars = staying
  const candidate = joinCandidate(state, defs, state.today)
  if (candidate !== null && candidate.plates >= REGULAR_JOIN_FIVE_STARS && staying.length < REGULAR_MAX) {
    const joined = { id: state.day, name: nameFor(state, defs, state.day), dish: candidate.dish }
    staying.push({ ...joined, hearts: REGULAR_START_HEARTS })
    state.today.regularJoined = joined
  }
  if (staying.length === 0) delete state.regulars
}
