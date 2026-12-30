// Formatting helpers for the end-of-day summary modal (Step 15): signed deltas with an arrow
// (never colour alone), the actionable takeaway, and stars. Pure, so they are tested.

import { TIER_RANK } from '../sim/constants.ts'
import { inSeason } from '../sim/season.ts'
import type { BottleneckHint } from '../sim/summary.ts'
import type { DayStats, Defs, GameState, Review } from '../sim/types.ts'
import { formatMoney } from './format.ts'
import type { StationEntry } from './stationStats.ts'
import { junctionText, type SpoilJunction } from './sideLoad.ts'

export type DeltaView = { arrow: '▲' | '▼' | '＝'; text: string; tone: 'good' | 'bad' | 'flat' }

/**
 * A change as arrow plus signed text. `betterWhen` says which direction is good (a shorter
 * wait is good). Values that round to zero at `digits` decimals show "＝ no change" with a
 * flat tone.
 */
export function deltaView(
  value: number | null,
  format: (abs: number) => string,
  betterWhen: 'higher' | 'lower' = 'higher',
  digits = 0,
): DeltaView | null {
  if (value === null || !Number.isFinite(value)) return null
  const scale = 10 ** digits
  const rounded = Math.round(value * scale) / scale
  if (rounded === 0) return { arrow: '＝', text: 'no change', tone: 'flat' }
  const up = rounded > 0
  const good = up === (betterWhen === 'higher')
  return { arrow: up ? '▲' : '▼', text: `${up ? '+' : '-'}${format(Math.abs(rounded))}`, tone: good ? 'good' : 'bad' }
}

export const moneyDelta = (cents: number | null): DeltaView | null => deltaView(cents, (a) => formatMoney(a))
export const countDelta = (n: number | null): DeltaView | null => deltaView(n, (a) => String(a))
export const pointsDelta = (n: number | null): DeltaView | null => deltaView(n, (a) => `${a} pts`)
export const secondsDelta = (n: number | null): DeltaView | null => deltaView(n, (a) => `${a.toFixed(1)} s`, 'lower', 1)
export const starsDelta = (n: number): DeltaView | null => deltaView(n, (a) => `${a.toFixed(1)}★`, 'higher', 1)

type ServedMenu = Pick<GameState, 'menu' | 'tier' | 'unlocked'>
type Takeaway = {
  kind: 'patience' | 'menu-gap' | 'price' | 'no-match' | 'queue' | 'waste' | 'closing' | 'no-customers' | 'none'
  text: string
  dish?: string
}

function noMatchTakeaway(day: DayStats, state: ServedMenu, defs: Defs): Takeaway {
  const season = { day: day.day, tier: state.tier }
  const onMenu = new Set(state.menu.map((entry) => entry.dish))
  const hasMain = state.menu.some(({ dish }) => {
    const def = defs.dishes[dish]
    return def !== undefined && def.addOn !== true && inSeason(season, defs, def)
  })
  const lead = `${day.lostNoMatch} ${day.lostNoMatch === 1 ? 'customer' : 'customers'} found no match.`
  if (!hasMain) {
    return { kind: 'menu-gap', text: `${lead} Put a main dish you can serve on the menu.` }
  }
  // At least half wanted a dish that is not listed and could not pay for the listed ones they like.
  const backup = day.lostBackup ?? 0
  if (backup > 1 && backup * 2 >= day.lostNoMatch) {
    return {
      kind: 'price',
      text: `${lead} ${backup} wanted a dish you don’t list and couldn’t afford your other dishes. Keep a cheap main on the menu.`,
    }
  }

  // No-match and queue-full losses are booked to first choice; patience is booked to the order.
  // A review can identify a no-match directly. Otherwise only use losses that the other reasons
  // can't explain. An unoffered first choice is a lead, not proof that adding it would fix the loss.
  const reviewed = new Set(day.reviews.filter((r) => r.reason === 'noMatch').map((r) => r.dish))
  const ranked = Object.entries(day.byDish).sort(([, a], [, b]) => b.lost - a.lost)
  const gaps = ranked.filter(([dish, { lost }]) => {
    const def = defs.dishes[dish]
    return !onMenu.has(dish) && def !== undefined && def.addOn !== true &&
      (def.requiresTier === undefined || TIER_RANK[def.requiresTier] <= TIER_RANK[state.tier]) &&
      inSeason(season, defs, def, day.day + 1) && (reviewed.has(dish) || lost > day.lostFull)
  })
  const gap = gaps.find(([dish]) => state.unlocked.includes(dish)) ?? gaps[0]
  if (gap !== undefined) {
    const [dish] = gap
    const name = defs.dishes[dish].name
    const action = state.unlocked.includes(dish) ? 'Try adding it in Menu and make sure it can reach the pass.' : 'Consider unlocking it for a new line.'
    return { kind: 'menu-gap', dish, text: `${lead} ${name} was a first choice but wasn’t on the menu. ${action}` }
  }

  const onMenuLosses = ranked.filter(([dish]) => onMenu.has(dish))
  const otherLosses = day.lostPatience + day.lostFull
  const pricey = onMenuLosses.find(([dish, { lost }]) => reviewed.has(dish) || lost > otherLosses)
  if (pricey !== undefined) {
    const [dish] = pricey
    const def = defs.dishes[dish]
    const action = def !== undefined && !inSeason(season, defs, def, day.day + 1)
      ? 'Review prices for the mains you’ll serve next.'
      : 'Try a lower price.'
    return { kind: 'price', dish, text: `${lead} At least one customer couldn’t afford their first choice: ${def?.name ?? dish}. ${action}` }
  }
  if (onMenuLosses.reduce((total, [, { lost }]) => total + lost, 0) > otherLosses) {
    return { kind: 'price', text: `${lead} At least one first choice on the menu was over budget. Try a lower price on one main.` }
  }
  return { kind: 'no-match', text: `${lead} Check which mains you offer and what they cost in the Menu tab.` }
}

/** One next step, using the menu locked during the completed service and the recorded loss evidence. */
export function dayTakeaway(
  day: DayStats,
  hint: BottleneckHint | null,
  state: ServedMenu,
  defs: Defs,
  junction: SpoilJunction | null = null,
): Takeaway {
  if (day.lostFull > (hint?.count ?? 0)) {
    return { kind: 'queue', text: 'Customers were turned away by a full queue. Try stocking the pass before the rush.' }
  }
  if (hint?.kind === 'noMatch') return noMatchTakeaway(day, state, defs)
  if (hint?.kind === 'patience') {
    const dish = hint.dish
    const waitsForDish = dish !== null && ((day.byDish[dish]?.lost ?? 0) > day.lostNoMatch + day.lostFull ||
      day.reviews.some((r) => r.reason === 'gaveUp' && r.dish === dish))
    const order = waitsForDish ? ` for ${defs.dishes[dish]?.name ?? dish}` : ''
    return { kind: 'patience', text: `Customers gave up waiting${order}. Try getting orders to the pass faster.` }
  }
  if (hint?.kind === 'waste') {
    if (junction !== null) return { kind: 'waste', text: junctionText(defs, junction) }
    const item = hint.item === null ? null : (defs.items[hint.item]?.name ?? hint.item)
    // Mostly on the pass shelf: the line makes more than it sells, rather than losing food on the way.
    const inService = hint.item === null ? 0 : (day.spoiledByItem[hint.item] ?? 0) - (day.overnightByItem[hint.item] ?? 0)
    const onShelf = hint.item === null ? 0 : (day.shelfByItem?.[hint.item] ?? 0)
    if (onShelf * 2 > inService) {
      return { kind: 'waste', text: `${item} went off on the pass shelf: you made more than you sold. Slow or pause the pantry that supplies it.` }
    }
    return { kind: 'waste', text: `${item ?? 'Food'} went to waste during service. Try slowing the pantry supply.` }
  }
  if (day.customers === 0) {
    return { kind: 'no-customers', text: 'No customers arrived. Run another service to see how the kitchen performs.' }
  }
  if (day.served < day.customers) {
    return { kind: 'closing', text: 'Some orders were still waiting at close. Try getting dishes to the pass sooner.' }
  }
  if (day.wasteOvernight > 0) {
    return { kind: 'waste', text: 'Food was left on the line at close. Try pausing pantries before closing.' }
  }
  return { kind: 'none', text: 'Everyone was served with no spoilage. Keep the setup for another service.' }
}

/** A boiler working at least this share of service is what limits pasta (GAME_DESIGN 5.4). */
const BOILER_BUSY_PERCENT = 90

/**
 * The second-boiler hint: the kitchen has one Boiler, it worked almost the whole service, customers
 * gave up waiting and a boiled-pasta dish lost some of them. Null otherwise, and null when the
 * service was not watched from its start (the counts are not saved).
 */
export function boilerHint(
  day: DayStats,
  buildings: GameState['buildings'],
  defs: Defs,
  stats: (id: number) => StationEntry | null,
): string | null {
  const boilers = Object.values(buildings).filter((b) => b.kind === 'boiler')
  if (boilers.length !== 1 || day.lostPatience === 0) return null
  const entry = stats(boilers[0].id)
  if (entry === null || entry.day !== day.day || entry.from !== 0 || entry.ticks === 0) return null
  const busy = Math.round((100 * entry.working) / entry.ticks)
  if (busy < BOILER_BUSY_PERCENT) return null
  const boiled = new Set(defs.stationRecipes.filter((r) => r.station === 'boiler').map((r) => r.output))
  const short = Object.entries(day.byDish).some(
    ([id, row]) => row.lost > 0 && (defs.dishes[id]?.inputs ?? []).some((input) => boiled.has(input)),
  )
  return short ? `Your one Boiler was busy ${busy}% of service. A second Boiler would cook more pasta.` : null
}

/** "★★★☆☆" for 3 stars (clamped to 0 to 5). */
export function starsText(stars: number): string {
  const n = Math.min(5, Math.max(0, Math.round(stars)))
  return '★'.repeat(n) + '☆'.repeat(5 - n)
}

export type DishActivity = { served: number; lost: number; sales: number }

/**
 * Splits the by-dish rows into dishes where something happened (any non-zero stat) and the rest,
 * which the summary folds behind a button. Both keep the given order.
 */
export function splitDishRows(ids: readonly string[], stats: ReadonlyMap<string, DishActivity>): { active: string[]; idle: string[] } {
  const busy = (id: string): boolean => {
    const r = stats.get(id)
    return r !== undefined && (r.served !== 0 || r.lost !== 0 || r.sales !== 0)
  }
  return { active: ids.filter(busy), idle: ids.filter((id) => !busy(id)) }
}

/** The disclosure button under the dish table. */
export function idleDishesLabel(count: number, open: boolean): string {
  return `${open ? 'Hide' : 'Show'} ${count} ${count === 1 ? 'dish' : 'dishes'} with no activity`
}

/** The "Add-ons sold" row: drinks and sides sold on top of a dish today (count and cents). */
export type AddOnsView = { count: number; cents: number }

/**
 * The row's values, or null when it has no place: no add-on was sold and none is on the menu (a restaurant without
 * drinks or sides, and every stall, sees no new row).
 */
export function addOnsView(
  day: Pick<DayStats, 'addOnsSold' | 'addOnRevenue'>,
  menu: GameState['menu'],
  defs: Defs,
): AddOnsView | null {
  const count = day.addOnsSold ?? 0
  const addOnOnMenu = menu.some((m) => defs.dishes[m.dish]?.addOn === true)
  if (count === 0 && !addOnOnMenu) return null
  return { count, cents: day.addOnRevenue ?? 0 }
}

export const MAX_REVIEWS = 3

/** Up to 3 reviews, lowest-rated first (stable for equal stars). */
export function pickReviews(reviews: readonly Review[]): Review[] {
  return reviews
    .map((r, i) => ({ r, i }))
    .sort((a, b) => a.r.stars - b.r.stars || a.i - b.i)
    .slice(0, MAX_REVIEWS)
    .map((x) => x.r)
}
