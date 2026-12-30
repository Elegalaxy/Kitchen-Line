// Finds lines that join on a belt without a merger. A belt takes items from its back and both
// sides but never takes turns, so when two buildings push into one belt, one line can be stuck
// waiting while the other goes first, and its food spoils. Pure: it reads the layout only
// (the day end has already cleared the items), so it works on the day summary.

import { neighbor } from '../sim/grid.ts'
import { leftOf, rightOf } from '../sim/logistics.ts'
import type { Building, DayStats, Defs, Dir, GameState, ItemId } from '../sim/types.ts'

type Layout = Pick<GameState, 'buildings'>

/** Fewer spoiled items than this is noise (one unsold dish), not a stuck line. */
export const JUNCTION_HINT_MIN_SPOILED = 3

export type SpoilJunction = { item: ItemId; x: number; y: number }

/** The directions a building pushes items to. */
function exits(b: Building): Dir[] {
  switch (b.kind) {
    case 'pass':
    case 'bin':
      return []
    case 'splitter':
      return [leftOf(b.dir), rightOf(b.dir)]
    case 'filter':
      return b.filterItem === null ? [b.dir] : [b.dir, leftOf(b.dir)]
    default:
      return [b.dir]
  }
}

type Feeder = { building: Building; dir: Dir }

/** The buildings that push into the tile (x, y). */
function feeders(state: Layout, x: number, y: number): Feeder[] {
  const out: Feeder[] = []
  for (const b of Object.values(state.buildings)) {
    for (const dir of exits(b)) {
      const n = neighbor(b.x, b.y, dir)
      if (n.x === x && n.y === y) out.push({ building: b, dir })
    }
  }
  return out
}

/** Every item type the line behind `f` can deliver, and how many tiles long that line is. */
function carried(state: Layout, defs: Defs, f: Feeder, seen: Set<number>): { items: Set<ItemId>; length: number } {
  const b = f.building
  if (seen.has(b.id)) return { items: new Set(), length: 0 }
  seen.add(b.id)
  if (b.kind === 'pantry') {
    seen.delete(b.id)
    return { items: new Set([b.ingredient]), length: 1 }
  }
  const incoming = new Set<ItemId>()
  let longest = 0
  for (const up of feeders(state, b.x, b.y)) {
    const r = carried(state, defs, up, seen)
    for (const item of r.items) incoming.add(item)
    longest = Math.max(longest, r.length)
  }
  seen.delete(b.id)
  let items = incoming
  if (b.kind === 'assembler') {
    items = new Set(b.recipe === null ? [] : [b.recipe])
  } else if (b.kind === 'filter' && b.filterItem !== null) {
    const filtered = b.filterItem
    items = new Set([...incoming].filter((i) => (f.dir === leftOf(b.dir)) === (i === filtered)))
  } else if (b.kind !== 'belt' && b.kind !== 'splitter' && b.kind !== 'merger' && b.kind !== 'filter') {
    // A station: what it can make out of what arrives.
    items = new Set(
      defs.stationRecipes.filter((r) => r.station === b.kind && incoming.has(r.input)).map((r) => r.output),
    )
  }
  return { items, length: longest + 1 }
}

/** True when the belts from `start` end at a building, not at an empty tile or in a loop. */
function leadsSomewhere(state: Layout, start: Building): boolean {
  const all = Object.values(state.buildings)
  const seen = new Set<number>()
  let cur = start
  while (cur.kind === 'belt') {
    if (seen.has(cur.id)) return false
    seen.add(cur.id)
    const n = neighbor(cur.x, cur.y, cur.dir)
    const next = all.find((b) => b.x === n.x && b.y === n.y)
    if (next === undefined) return false
    cur = next
  }
  return true
}

/** True when two or more buildings push into the belt on tile (x, y), and that belt leads somewhere. */
export function isJunction(state: Layout, x: number, y: number): boolean {
  const belt = Object.values(state.buildings).find((b) => b.kind === 'belt' && b.x === x && b.y === y)
  return belt !== undefined && leadsSomewhere(state, belt) && feeders(state, x, y).length > 1
}

/**
 * The belt to fix after a day with spoilage: the most spoiled item (during service, short of the
 * pass: shelf waste is over-supply, not a junction) whose line joins another on a belt, at the
 * junction nearest its source. Null when there is none.
 */
export function findSpoilJunction(
  state: Layout,
  defs: Defs,
  day: Pick<DayStats, 'spoiledByItem' | 'overnightByItem' | 'shelfByItem'>,
): SpoilJunction | null {
  const spoiled = Object.entries(day.spoiledByItem)
    .map(([item, n]) => [item, n - (day.overnightByItem?.[item] ?? 0) - (day.shelfByItem?.[item] ?? 0)] as const)
    .filter(([, n]) => n >= JUNCTION_HINT_MIN_SPOILED)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  if (spoiled.length === 0) return null
  const junctions = Object.values(state.buildings)
    .filter((b) => b.kind === 'belt' && isJunction(state, b.x, b.y))
    .map((b) => {
      const lines = feeders(state, b.x, b.y).map((f) => carried(state, defs, f, new Set([b.id])))
      return { x: b.x, y: b.y, lines }
    })
  for (const [item] of spoiled) {
    const found = junctions
      .flatMap((j) => j.lines.filter((l) => l.items.has(item)).map((l) => ({ x: j.x, y: j.y, length: l.length })))
      .sort((a, b) => a.length - b.length || a.y - b.y || a.x - b.x)[0]
    if (found !== undefined) return { item, x: found.x, y: found.y }
  }
  return null
}

/** The belt to mark on the grid: yesterday's junction, until it is fixed. Null during service. */
export function markedJunction(
  state: Pick<GameState, 'buildings' | 'phase' | 'lastDay'>,
  defs: Defs,
): SpoilJunction | null {
  if (state.phase === 'service' || state.lastDay === null) return null
  return findSpoilJunction(state, defs, state.lastDay)
}

/** The tile-info addition for the marked belt. */
export const MARK_TEXT = 'Marked: lines join here, a Merger would let them take turns.'

/** The sentence shown on the day summary. */
export function junctionText(defs: Defs, j: SpoilJunction): string {
  const item = defs.items[j.item]?.name ?? j.item
  return `${item} spoiled during service. Its line joins another on the belt at ${j.x}, ${j.y} with no merger, so one line can be stuck waiting. Replace that belt with a Merger so they take turns. It is marked ! on the grid.`
}
