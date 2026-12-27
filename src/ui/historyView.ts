// The day history as chart bars and summary figures (GAME_DESIGN section 10). Pure.
// The chart has one slot per kept day; profit rises above the zero line, loss hangs below it,
// so the sign shows without colour.

import { HISTORY_DAYS } from '../sim/constants.ts'
import type { DayRecord } from '../sim/types.ts'

export const CHART_WIDTH = 300
export const CHART_HEIGHT = 96

export type Bar = { day: number; x: number; y: number; width: number; height: number; loss: boolean }

export function historyBars(history: readonly DayRecord[]): { bars: Bar[]; zeroY: number } {
  const high = Math.max(0, ...history.map((h) => h.profit))
  const low = Math.min(0, ...history.map((h) => h.profit))
  const range = high - low || 1
  // One unit of margin so a bar never touches the edge.
  const scale = (CHART_HEIGHT - 2) / range
  const zeroY = high - low === 0 ? CHART_HEIGHT - 1 : 1 + high * scale
  const slot = CHART_WIDTH / HISTORY_DAYS
  const bars = history.map((h, i) => {
    const height = h.profit === 0 ? 1 : Math.max(1, Math.abs(h.profit) * scale)
    return { day: h.day, x: i * slot + 1, y: h.profit < 0 ? zeroY : zeroY - height, width: slot - 2, height, loss: h.profit < 0 }
  })
  return { bars, zeroY }
}

/** Latest day, its change on the day before (null on the first), the best and the average profit. */
export function historySummary(history: readonly DayRecord[]): { last: DayRecord; change: number | null; best: DayRecord; average: number } | null {
  const last = history[history.length - 1]
  if (last === undefined) return null
  const before = history[history.length - 2]
  return {
    last,
    change: before === undefined ? null : last.profit - before.profit,
    best: history.reduce((a, b) => (b.profit > a.profit ? b : a)),
    average: Math.round(history.reduce((sum, h) => sum + h.profit, 0) / history.length),
  }
}
