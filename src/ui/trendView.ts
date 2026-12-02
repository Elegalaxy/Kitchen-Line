// View helpers for daily trends (GAME_DESIGN 9): the build-phase announcement and the summary line.
// Restaurant tier only (both return null at the stall). Pure, so they are unit-tested.

import { TREND_WEIGHT_FACTOR } from '../sim/constants.ts'
import { ruleEffects } from '../sim/rules.ts'
import { currentTrend } from '../sim/trend.ts'
import type { Defs, GameState } from '../sim/types.ts'

export type TrendView = {
  dish: string
  name: string
  emoji: string
  /** "Today's trend: Fries, 2x demand" (plus ", sells for 20% extra" with the Trendsetter house rule) */
  text: string
  /** Short form for the top bar: "Fries ×2". */
  short: string
  /** "×2", the part of `short` a crowded top bar leaves out. */
  factor: string
  onMenu: boolean
  /** What to do about it while the dish is off the menu (it can only be added in the build phase), else null. */
  hint: string | null
}

/** The lines behind the top bar's trend stat. */
export function trendDetails(view: TrendView): string[] {
  return [view.text, view.hint ?? 'On your menu.']
}

/** The trend of the day in progress (build or service), or null at the stall / with fewer than 2 unlocked dishes. */
export function trendView(state: GameState, defs: Defs): TrendView | null {
  const dish = currentTrend(state, defs)
  if (dish === null) return null
  const def = defs.dishes[dish]
  const name = def?.name ?? dish
  const onMenu = state.menu.some((m) => m.dish === dish)
  const factor = TREND_WEIGHT_FACTOR
  const bonus = ruleEffects(state, defs).trendBonusPercent // Trendsetter house rule
  return {
    dish,
    name,
    emoji: def?.emoji ?? '',
    text: `Today's trend: ${name}, ${factor}x demand${bonus > 0 ? `, sells for ${bonus}% extra` : ''}`,
    short: `${name} ×${factor}`,
    factor: `×${factor}`,
    onMenu,
    hint: onMenu
      ? null
      : state.phase === 'build'
        ? `Not on your menu yet: add ${name} to catch the demand.`
        : `Not on your menu. Add ${name} to catch the demand once the menu unlocks.`,
  }
}

export type TrendSummary = { name: string; emoji: string; served: number; lost: number; onMenu: boolean }

/** How the finished day's trend dish did, or null at the stall. The pool is the unlocked dishes (they cannot change between service and summary). */
export function trendSummary(state: GameState, defs: Defs): TrendSummary | null {
  const last = state.lastDay
  if (last === null) return null
  const dish = currentTrend(state, defs, last.day)
  if (dish === null) return null
  const def = defs.dishes[dish]
  const stats = last.byDish[dish]
  return {
    name: def?.name ?? dish,
    emoji: def?.emoji ?? '',
    served: stats?.served ?? 0,
    lost: stats?.lost ?? 0,
    onMenu: state.menu.some((m) => m.dish === dish),
  }
}
