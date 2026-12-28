// View helper for the dining room section of the Upgrades tab (GAME_DESIGN 6.7): the KPI values and one entry per
// tile with its visible label (never colour alone). Table statuses come from the sim (sim/dining.ts).

import { WAITER_MAX } from '../sim/constants.ts'
import { diningView } from '../sim/dining.ts'
import { wagesDue } from '../sim/overhead.ts'
import type { Defs, DiningPiece, GameState } from '../sim/types.ts'
import { formatMoney } from './format.ts'

export type DiningTile = {
  x: number
  y: number
  kind: DiningPiece | 'door' | 'empty'
  icon: string
  /** Visible text: "served", "cosy", "no waiter", "blocked", "plant", "door" or empty. */
  text: string
  tone: 'good' | 'warn' | 'bad' | 'plain'
  label: string
}

export type DiningPanelView = {
  width: number
  tables: string
  tip: string
  wages: string
  tipsLastDay: string
  waiters: number
  waiterMax: number
  /** Why the room cannot be changed right now, or null. */
  readOnly: string | null
  tiles: DiningTile[]
}

export function diningPanelView(state: GameState, defs: Defs): DiningPanelView | null {
  const def = defs.dining
  if (def === undefined || state.tier !== 'restaurant') return null
  const view = diningView(state, defs)
  const tiles: DiningTile[] = []
  for (let y = 0; y < def.height; y += 1) {
    for (let x = 0; x < def.width; x += 1) {
      const where = `column ${x + 1}, row ${y + 1}`
      const piece = state.dining?.pieces.find((p) => p.x === x && p.y === y)?.piece
      if (x === def.door.x && y === def.door.y) {
        tiles.push({ x, y, kind: 'door', icon: '🚪', text: 'door', tone: 'plain', label: `Door, ${where}` })
      } else if (piece === undefined) {
        tiles.push({ x, y, kind: 'empty', icon: '', text: '', tone: 'plain', label: `Empty, ${where}` })
      } else if (piece === 'plant') {
        tiles.push({ x, y, kind: piece, icon: def.pieces.plant.emoji, text: 'plant', tone: 'plain', label: `Plant, ${where}` })
      } else {
        const table = view.tables.find((t) => t.x === x && t.y === y)
        const status = table?.status ?? 'blocked'
        const text = status === 'served' ? (table?.cosy === true ? 'cosy' : 'served') : status === 'noWaiter' ? 'no waiter' : 'blocked'
        const tone = status === 'served' ? 'good' : status === 'noWaiter' ? 'warn' : 'bad'
        tiles.push({ x, y, kind: piece, icon: def.pieces.table.emoji, text, tone, label: `Table (${text}), ${where}` })
      }
    }
  }
  return {
    width: def.width,
    tables: `${view.served} / ${view.tables.length}`,
    tip: `${view.tipPercent}%`,
    wages: `${formatMoney(wagesDue(state))} / night`,
    tipsLastDay: state.lastDay === null ? '–' : formatMoney(state.lastDay.tips ?? 0),
    waiters: state.dining?.waiters ?? 0,
    waiterMax: WAITER_MAX,
    readOnly: state.phase === 'build' ? null : 'Only between days: wait for the day to end',
    tiles,
  }
}
