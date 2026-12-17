// End-of-day summary (plan Step 15). `summarizeDay` is pure: it turns a finished day's stats
// into KPI values, deltas against the previous day, the worst dish and a bottleneck hint. It
// returns ids only; the UI looks up names. Reputation is not part of DayStats, so the caller
// passes it in (`now`, and `atDayStart` for the change over the day).
//
// Bottleneck hint rule: three reasons compete, each with a count: lost to patience
// (`lostPatience`), lost to no match (`lostNoMatch`) and items that spoiled during service
// (`wasteSpoiled` minus `wasteOvernight`: what was thrown away at close is not a hint).
// The largest count wins; ties go patience, then noMatch, then waste. All counts 0 means no
// hint (null). Queue-full losses and binned/destroyed waste are not hints. The dish named
// for patience is the worst dish; the item named for waste is the item that spoiled most
// (ties by id). Drinks pack: a day with drinks sold adds `addOns` (count and cents) to the summary. Catering: a day with an accepted order adds `catering` (dish, amount, delivered, done, revenue, and `second` for a two-dish order).

import { TICKS_PER_SECOND } from './constants.ts'
import { profitOf } from './economy.ts'
import type { DayStats, DishId, ItemId } from './types.ts'

export type BottleneckHint =
  | { kind: 'patience'; dish: DishId | null; count: number }
  | { kind: 'noMatch'; count: number }
  | { kind: 'waste'; item: ItemId | null; count: number }

export type DishRow = { dish: DishId; served: number; lost: number; sales: number }

/** Change against the previous day; every field is null when there is no previous day. */
export type SummaryDeltas = {
  profit: number
  served: number
  /** Percentage points. Null when either day had no customers. */
  servedPct: number | null
  /** Seconds. Null when either day served nobody. */
  avgWaitSec: number | null
}

export type DaySummary = {
  day: number
  profit: number
  sales: number
  ingredientCost: number
  served: number
  customers: number
  /** Whole percent of customers served; null when no customers came. */
  servedPct: number | null
  reputation: number
  /** Reputation change over the day (now minus the value when service opened). */
  reputationDelta: number
  /** Average wait of served customers in seconds; null when nobody was served. */
  avgWaitSec: number | null
  /** Null when there is no previous day. */
  deltas: SummaryDeltas | null
  /** Dish rows with any activity, most sales first (ties by id). */
  dishes: DishRow[]
  /** The dish with the most losses; null when nothing was lost. */
  worstDish: DishId | null
  bottleneckHint: BottleneckHint | null
  /** Drinks sold on top of a dish today (count, cents; already in `sales`). Absent when none sold (drinks pack). */
  addOns?: { sold: number; revenue: number }
  /** Today's catering order (GAME_DESIGN 6.5); absent on days without an accepted order. Its money is already in `sales`, not in `served`. */
  catering?: { dish: DishId; qty: number; delivered: number; done: boolean; revenue: number; second?: { dish: DishId; qty: number; delivered: number } }
}

/** One decimal, the precision the UI shows reputation at. */
function round1(n: number): number {
  return Math.round(n * 10) / 10
}

function servedPctOf(s: DayStats): number | null {
  return s.customers === 0 ? null : Math.round((s.served / s.customers) * 100)
}

function avgWaitOf(s: DayStats): number | null {
  return s.served === 0 ? null : s.waitTicksTotal / s.served / TICKS_PER_SECOND
}

/** Key with the largest value above 0; ties go to the smaller key. Null when none. */
function maxKey(record: Record<string, number>): string | null {
  let best: string | null = null
  let bestValue = 0
  for (const key of Object.keys(record).sort()) {
    const v = record[key] ?? 0
    if (v > bestValue) {
      best = key
      bestValue = v
    }
  }
  return best
}

export function worstDishOf(stats: DayStats): DishId | null {
  const lost: Record<string, number> = {}
  for (const [dish, d] of Object.entries(stats.byDish)) lost[dish] = d.lost
  return maxKey(lost)
}

export function bottleneckHintOf(stats: DayStats): BottleneckHint | null {
  const patience = stats.lostPatience
  const noMatch = stats.lostNoMatch
  const waste = stats.wasteSpoiled - stats.wasteOvernight // left-at-close items are not a hint
  const top = Math.max(patience, noMatch, waste)
  if (top <= 0) return null
  if (patience === top) return { kind: 'patience', dish: worstDishOf(stats), count: patience }
  if (noMatch === top) return { kind: 'noMatch', count: noMatch }
  const duringService: Record<string, number> = {}
  for (const [item, n] of Object.entries(stats.spoiledByItem)) duringService[item] = n - (stats.overnightByItem[item] ?? 0)
  return { kind: 'waste', item: maxKey(duringService), count: waste }
}

function nullableDiff(a: number | null, b: number | null): number | null {
  return a === null || b === null ? null : a - b
}

export function summarizeDay(
  stats: DayStats,
  prevStats: DayStats | null,
  reputation: { now: number; atDayStart: number },
): DaySummary {
  const profit = profitOf(stats)
  const servedPct = servedPctOf(stats)
  const avgWaitSec = avgWaitOf(stats)
  const dishes = Object.entries(stats.byDish)
    .map(([dish, d]) => ({ dish, served: d.served, lost: d.lost, sales: d.sales }))
    .filter((r) => r.served > 0 || r.lost > 0)
    .sort((a, b) => b.sales - a.sales || (a.dish < b.dish ? -1 : a.dish > b.dish ? 1 : 0))
  const deltas: SummaryDeltas | null =
    prevStats === null
      ? null
      : {
          profit: profit - profitOf(prevStats),
          served: stats.served - prevStats.served,
          servedPct: nullableDiff(servedPct, servedPctOf(prevStats)),
          avgWaitSec: nullableDiff(avgWaitSec, avgWaitOf(prevStats)),
        }
  return {
    day: stats.day,
    profit,
    sales: stats.sales,
    ingredientCost: stats.ingredientCost,
    served: stats.served,
    customers: stats.customers,
    servedPct,
    reputation: reputation.now,
    reputationDelta: round1(reputation.now) - round1(reputation.atDayStart),
    avgWaitSec,
    deltas,
    dishes,
    worstDish: worstDishOf(stats),
    bottleneckHint: bottleneckHintOf(stats),
    ...((stats.addOnsSold ?? 0) > 0 ? { addOns: { sold: stats.addOnsSold ?? 0, revenue: stats.addOnRevenue ?? 0 } } : {}),
    ...(stats.catering !== undefined ? { catering: { ...stats.catering, ...(stats.catering.second !== undefined ? { second: { ...stats.catering.second } } : {}) } } : {}),
  }
}
