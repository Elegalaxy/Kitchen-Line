// The dining room (GAME_DESIGN 6.7), restaurant tier: a small room of tables and plants, separate from the kitchen.
// A table is reachable when it touches (4 directions) a free tile connected to the door; a reachable table is cosy
// when it touches a plant. Each waiter serves TABLES_PER_WAITER reachable tables, cosy ones first, then in placement
// order. Served tables set the tip percent and add waiting places. No random draws: without a dining room the run is
// the same as before. Branches have none.

import {
  DINING_PLACES_MAX,
  TABLES_PER_PLACE,
  TABLES_PER_WAITER,
  TIP_MIN_STARS,
  TIP_PER_COSY_TABLE,
  TIP_PER_TABLE,
} from './constants.ts'
import type { Customer, Defs, DiningDef, DiningPiece, GameState, RejectReason } from './types.ts'

export type TableStatus = 'served' | 'noWaiter' | 'blocked'
export type DiningTable = { x: number; y: number; status: TableStatus; cosy: boolean }
export type DiningView = { tables: DiningTable[]; served: number; tipPercent: number; extraPlaces: number }

const NEIGHBOURS = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const

/** The indexes of the free tiles connected to the door. */
function freeFromDoor(def: DiningDef, used: ReadonlySet<number>): Set<number> {
  const start = def.door.y * def.width + def.door.x
  const seen = new Set<number>()
  if (used.has(start)) return seen
  seen.add(start)
  const queue = [start]
  for (let i = 0; i < queue.length; i += 1) {
    const x = queue[i] % def.width
    const y = Math.floor(queue[i] / def.width)
    for (const [dx, dy] of NEIGHBOURS) {
      const nx = x + dx
      const ny = y + dy
      const at = ny * def.width + nx
      if (nx < 0 || ny < 0 || nx >= def.width || ny >= def.height || used.has(at) || seen.has(at)) continue
      seen.add(at)
      queue.push(at)
    }
  }
  return seen
}

/** Each table's status (in placement order), the tip percent and the extra waiting places. */
export function diningView(state: Pick<GameState, 'tier' | 'dining'>, defs: Defs): DiningView {
  const def = defs.dining
  const dining = state.dining
  if (def === undefined || dining === undefined || state.tier !== 'restaurant') return { tables: [], served: 0, tipPercent: 0, extraPlaces: 0 }
  const index = (x: number, y: number): number => y * def.width + x
  const used = new Set(dining.pieces.map((p) => index(p.x, p.y)))
  const plants = new Set(dining.pieces.filter((p) => p.piece === 'plant').map((p) => index(p.x, p.y)))
  const free = freeFromDoor(def, used)
  const touches = (x: number, y: number, set: ReadonlySet<number>): boolean =>
    NEIGHBOURS.some(([dx, dy]) => x + dx >= 0 && y + dy >= 0 && x + dx < def.width && y + dy < def.height && set.has(index(x + dx, y + dy)))
  const tables: DiningTable[] = dining.pieces
    .filter((p) => p.piece === 'table')
    .map((p) => {
      const reachable = touches(p.x, p.y, free)
      return { x: p.x, y: p.y, status: reachable ? 'noWaiter' : 'blocked', cosy: reachable && touches(p.x, p.y, plants) }
    })
  const reachable = tables.filter((t) => t.status !== 'blocked')
  const order = [...reachable.filter((t) => t.cosy), ...reachable.filter((t) => !t.cosy)]
  const served = order.slice(0, dining.waiters * TABLES_PER_WAITER)
  for (const t of served) t.status = 'served'
  return {
    tables,
    served: served.length,
    tipPercent: served.reduce((sum, t) => sum + (t.cosy ? TIP_PER_COSY_TABLE : TIP_PER_TABLE), 0),
    extraPlaces: Math.min(DINING_PLACES_MAX, Math.floor(served.length / TABLES_PER_PLACE)),
  }
}

/** Why `piece` cannot be put on (x, y) right now, or null. */
export function placeDiningProblem(state: GameState, defs: Defs, piece: DiningPiece, x: number, y: number): RejectReason | null {
  if (state.phase !== 'build') return 'wrong phase'
  if (state.tier !== 'restaurant') return 'locked by tier'
  const def = defs.dining
  if (def === undefined || (piece !== 'table' && piece !== 'plant') || !Number.isInteger(x) || !Number.isInteger(y)) return 'invalid command'
  if (x < 0 || y < 0 || x >= def.width || y >= def.height) return 'out of bounds'
  if (x === def.door.x && y === def.door.y) return 'keep the door clear'
  if (state.dining?.pieces.some((p) => p.x === x && p.y === y) === true) return 'occupied'
  if (state.money < def.pieces[piece].cost) return 'cannot afford'
  return null
}

/** The tip in cents on top of the menu price: happy ordinary customers (regulars included) only; never critics (catering has no customer). */
export function tipFor(state: Pick<GameState, 'tier' | 'dining'>, defs: Defs, customer: Customer, stars: number): number {
  if (customer.critic === true || stars < TIP_MIN_STARS || state.dining === undefined) return 0
  return Math.round((customer.price * diningView(state, defs).tipPercent) / 100)
}
