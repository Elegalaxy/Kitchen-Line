// Copy and paste of a rectangle of buildings (GAME_DESIGN section 13). Pure: no DOM, no store.
// Copy takes every building whose whole footprint lies inside the rectangle, except the pass,
// with its settings but none of the items in it. A paste is a list of ordinary `place`
// commands, so the sim applies the placing rules and the price; the store runs the list
// all-or-nothing as one undo entry. The block is anchored at the top-left of what was copied
// and is never rotated.

import { canPlace, footprint, placeCost } from '../sim/grid.ts'
import type { PlaceCommand, Point } from '../sim/grid.ts'
import type { BuildingKind, Defs, Dir, GameState, PlaceConfig, RejectReason } from '../sim/types.ts'
import { configOf } from './undo.ts'

export type ClipPiece = { kind: BuildingKind; dx: number; dy: number; dir: Dir; config?: PlaceConfig }
export type Clip = { pieces: ClipPiece[] }

export type Rect = { from: Point; to: Point }

function inside(r: Rect, p: Point): boolean {
  return (
    p.x >= Math.min(r.from.x, r.to.x) &&
    p.x <= Math.max(r.from.x, r.to.x) &&
    p.y >= Math.min(r.from.y, r.to.y) &&
    p.y <= Math.max(r.from.y, r.to.y)
  )
}

/** The buildings the rectangle would copy, or null when there are none. */
export function captureRect(state: GameState, rect: Rect): Clip | null {
  const found = Object.values(state.buildings).filter(
    (b) => b.kind !== 'pass' && footprint(b.kind, b.x, b.y, b.dir).every((t) => inside(rect, t)),
  )
  if (found.length === 0) return null
  const tiles = found.flatMap((b) => footprint(b.kind, b.x, b.y, b.dir))
  const left = Math.min(...tiles.map((t) => t.x))
  const top = Math.min(...tiles.map((t) => t.y))
  const pieces = found
    .sort((a, b) => a.y - b.y || a.x - b.x)
    .map((b): ClipPiece => {
      const config = configOf(b)
      return { kind: b.kind, dx: b.x - left, dy: b.y - top, dir: b.dir, ...(config === undefined ? {} : { config }) }
    })
  return { pieces }
}

export function pasteCommands(clip: Clip, at: Point): PlaceCommand[] {
  return clip.pieces.map(({ dx, dy, kind, dir, config }) => ({
    type: 'place',
    kind,
    x: at.x + dx,
    y: at.y + dy,
    dir,
    ...(config === undefined ? {} : { config }),
  }))
}

export type PastePlan = {
  commands: PlaceCommand[]
  pieces: { kind: BuildingKind; dir: Dir; tiles: Point[]; reason: RejectReason | null }[]
  /** Full price in cents. */
  cost: number
  /** Why the whole paste is refused, or null. */
  reason: RejectReason | null
}

export function planPaste(state: GameState, defs: Defs, clip: Clip, at: Point): PastePlan {
  const commands = pasteCommands(clip, at)
  // Everything but money is checked per piece; money is checked on the total.
  const rich = { ...state, money: Number.MAX_SAFE_INTEGER }
  const pieces = commands.map((cmd) => ({
    kind: cmd.kind,
    dir: cmd.dir,
    tiles: footprint(cmd.kind, cmd.x, cmd.y, cmd.dir),
    reason: canPlace(rich, defs, cmd),
  }))
  const cost = commands.reduce((sum, cmd) => sum + placeCost(defs, cmd), 0)
  const reason = pieces.find((p) => p.reason !== null)?.reason ?? (cost > state.money ? 'cannot afford' : null)
  return { commands, pieces, cost, reason }
}
