// Away pay (GAME_DESIGN 4, "While you are away"). The missed days are not simulated: the player is paid a share
// of the last finished day, once per absence, in whole shifts up to a cap. Restaurant tier only. Money only: no
// day, tick, random draw, goal or total changes. Pure: the caller supplies the elapsed time.

import { AWAY_PERCENT, AWAY_SHIFT_CAP, AWAY_SHIFT_HOURS } from './constants.ts'
import { profitOf } from './economy.ts'
import type { GameState } from './types.ts'

const SHIFT_MS = AWAY_SHIFT_HOURS * 60 * 60 * 1000

export type AwayPay = { shifts: number; flagship: number; branches: number; total: number }

/** Whole shifts in `ms` of absence, 0 to the cap. A negative or unreadable difference is 0. */
export function awayShifts(ms: number): number {
  if (!(ms > 0)) return 0
  return Math.min(AWAY_SHIFT_CAP, Math.floor(ms / SHIFT_MS))
}

/**
 * Cents paid for `shifts` shifts. `total` is authoritative; `flagship` and `branches` are the display split and
 * sum to it. All zero at the stall or before the first finished day. Closed branches do not count.
 */
export function awayPay(state: Pick<GameState, 'tier' | 'lastDay' | 'branches'>, shifts: number): AwayPay {
  const day = state.lastDay
  if (state.tier !== 'restaurant' || day === null || !(shifts > 0)) return { shifts, flagship: 0, branches: 0, total: 0 }
  const open = new Set((state.branches ?? []).map((b) => b.id))
  const flagshipDay = profitOf(day)
  const branchDay = (day.branches ?? []).filter((b) => open.has(b.id)).reduce((sum, b) => sum + b.net, 0)
  const perShift = (cents: number): number => Math.round((Math.max(0, cents) * AWAY_PERCENT) / 100)
  const total = shifts * perShift(flagshipDay + branchDay)
  const flagship = Math.min(total, shifts * perShift(flagshipDay))
  return { shifts, flagship, branches: total - flagship, total }
}
