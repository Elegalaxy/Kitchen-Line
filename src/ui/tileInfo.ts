// What is on a grid tile, for the hover tooltip and the keyboard tile-info line (plan Step 18):
// each item held by the building on the tile with its freshness in seconds left. Freshness is
// `spoilTicks - (tick - bornTick)` (sim/spoil.ts: an item spoils once its age reaches
// spoilTicks, longer with the Cold room house rule), shown in whole seconds rounded up so "0 s" never shows for a live item.
// Items without a shelf life (potatoes, patties, ...) read "does not spoil". Pure, no DOM.

import { buildingAt } from '../sim/grid.ts'
import { ruleEffects, spoilLife } from '../sim/rules.ts'
import { buildingItems } from '../sim/spoil.ts'
import { isPro } from '../sim/stations.ts'
import type { Defs, GameState, Item } from '../sim/types.ts'
import { STATUS_TEXT } from './format.ts'
import { variantName } from './palette.ts'
import { shownStatus } from './shownStatus.ts'

export const TICKS_PER_SECOND = 10

/**
 * Whole seconds of shelf life left (at least 1 while the item exists), or null if it never spoils.
 * `spoilPercent` is the run's shelf life percent (sim/rules.ts).
 */
export function freshnessSeconds(defs: Defs, item: Item, tick: number, spoilPercent = 100): number | null {
  const base = defs.items[item.type]?.spoilTicks
  if (base === undefined) return null
  return Math.max(1, Math.ceil((spoilLife(base, spoilPercent) - (tick - item.bornTick)) / TICKS_PER_SECOND))
}

export type TileItem = { name: string; emoji: string; seconds: number | null; text: string }

/** One entry per item held by the building on tile (x, y); empty when there is none. */
export function tileItems(state: GameState, defs: Defs, x: number, y: number): TileItem[] {
  const id = buildingAt(state, x, y)
  if (id === null) return []
  const { spoilPercent } = ruleEffects(state, defs)
  return buildingItems(state.buildings[id]).map((item) => {
    const def = defs.items[item.type]
    const name = def?.name ?? item.type
    const seconds = freshnessSeconds(defs, item, state.tick, spoilPercent)
    return {
      name,
      emoji: def?.emoji ?? '?',
      seconds,
      text: seconds === null ? `${name}: does not spoil` : `${name}: fresh for ${seconds} s`,
    }
  })
}

/** One line per distinct item line: identical ones are merged with a count ("Rolled dough ×2: does not spoil"). */
function mergedLines(items: TileItem[]): string[] {
  const counts = new Map<string, { item: TileItem; count: number }>()
  for (const item of items) {
    const seen = counts.get(item.text)
    if (seen === undefined) counts.set(item.text, { item, count: 1 })
    else seen.count += 1
  }
  return [...counts.values()].map(({ item, count }) =>
    count === 1 ? item.text : `${item.name} ×${count}${item.text.slice(item.name.length)}`,
  )
}

/** Tooltip lines for the tile (the same text keyboard users read under the grid). */
export function tileTooltip(state: GameState, defs: Defs, x: number, y: number): string[] {
  return mergedLines(tileItems(state, defs, x, y))
}

/** One sentence about the tile: building, status and held items. Null for an empty tile. */
export function tileSummary(state: GameState, defs: Defs, x: number, y: number): string | null {
  const id = buildingAt(state, x, y)
  if (id === null) return null
  const b = state.buildings[id]
  const items = tileItems(state, defs, x, y)
  const name = isPro(b) ? variantName(defs, b.kind) : defs.buildings[b.kind].name
  const where = `${name} at ${b.x}, ${b.y} (${STATUS_TEXT[shownStatus(state.phase, b)].word})`
  return items.length === 0 ? `${where}: no items.` : `${where}: ${mergedLines(items).join('; ')}.`
}
