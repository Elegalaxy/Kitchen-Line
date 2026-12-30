// Spoilage (plan Step 9, GAME_DESIGN 5.2: only fresh produce and finished dishes spoil).
// At the start of every tick (after events are cleared, before anything moves) each item
// whose def has `spoilTicks` and whose age `tick - bornTick` is at least `spoilTicks` is
// removed wherever it is: belt slot, station input or output, assembler input or output,
// routing buffer, pass shelf. Each removal adds 1 to `today.wasteSpoiled` and pushes a
// `spoiled` event at the building's anchor tile. An item born at tick B therefore
// spoils during tick B + spoilTicks. Items without `spoilTicks` (potatoes) never spoil.
// Buildings are visited by id, belt slots back to front, so the order is deterministic.
// `clearOvernight` (called by day.ts at day end) throws away EVERYTHING still held: it adds to
// `wasteSpoiled` / `spoiledByItem` like spoilage and also to `wasteOvernight` / `overnightByItem`
// so the summary can split "left at close" from normal spoilage. No per-item events.
// House rules (rules.ts, GAME_DESIGN 8.2): Cold room makes every shelf life longer; Night shelf keeps the
// pass shelves through the cleanup (the kept dishes keep `bornTick`; `tick` only advances during service).

import { ruleEffects, spoilLife } from './rules.ts'
import type { Building, DayStats, Defs, GameState, Item } from './types.ts'

/** Every item a building holds, in a fixed order. */
export function buildingItems(b: Building): Item[] {
  switch (b.kind) {
    case 'belt':
      return b.slots.filter((i): i is Item => i !== null)
    case 'splitter':
    case 'merger':
    case 'filter':
      return b.buf === null ? [] : [b.buf]
    case 'chopper':
    case 'blender':
    case 'oven':
    case 'freezer':
    case 'boiler':
    case 'fryer':
    case 'stove':
      return b.output === null ? [...b.input] : [...b.input, b.output]
    case 'assembler': {
      const held = Object.keys(b.inputs)
        .sort()
        .flatMap((k) => b.inputs[k] ?? [])
      return b.output === null ? held : [...held, b.output]
    }
    case 'pass':
      return [...b.shelf]
    default:
      return []
  }
}

/** True when `item` has reached its shelf life (at `spoilPercent` of the base, see rules.ts) at tick `tick`. */
export function isSpoiled(defs: Defs, item: Item, tick: number, spoilPercent = 100): boolean {
  const life = defs.items[item.type]?.spoilTicks
  return life !== undefined && tick - item.bornTick >= spoilLife(life, spoilPercent)
}

/** Remove every spoiled item from `b`; returns the removed items. */
function removeSpoiled(b: Building, defs: Defs, tick: number, spoilPercent: number): Item[] {
  const gone: Item[] = []
  const bad = (i: Item | null): boolean => {
    if (i === null || !isSpoiled(defs, i, tick, spoilPercent)) return false
    gone.push(i)
    return true
  }
  switch (b.kind) {
    case 'belt':
      if (bad(b.slots[0])) b.slots[0] = null
      if (bad(b.slots[1])) b.slots[1] = null
      break
    case 'splitter':
    case 'merger':
    case 'filter':
      if (bad(b.buf)) b.buf = null
      break
    case 'chopper':
    case 'blender':
    case 'oven':
    case 'freezer':
    case 'boiler':
    case 'fryer':
    case 'stove': {
      const kept = b.input.filter((i) => !bad(i))
      if (kept.length !== b.input.length) {
        // The item being worked on is gone: restart progress for the next one.
        if (kept[0] !== b.input[0]) b.progress = 0
        b.input = kept
      }
      if (bad(b.output)) b.output = null
      break
    }
    case 'assembler': {
      for (const k of Object.keys(b.inputs).sort()) {
        const list = b.inputs[k] ?? []
        const kept = list.filter((i) => !bad(i))
        if (kept.length !== list.length) b.inputs[k] = kept
      }
      if (bad(b.output)) b.output = null
      break
    }
    case 'pass':
      if (b.shelf.some((i) => isSpoiled(defs, i, tick, spoilPercent))) b.shelf = b.shelf.filter((i) => !bad(i))
      break
    default:
      break
  }
  return gone
}

/** Note that a dish went off on a pass shelf (made faster than it sold), not on the way there. Mutates `day`. */
export function countShelfSpoil(day: DayStats, type: string): void {
  const shelf = (day.shelfByItem ??= {})
  shelf[type] = (shelf[type] ?? 0) + 1
}

/** Remove all spoiled items from the state. Mutates `state`. */
export function stepSpoilage(state: GameState, defs: Defs): void {
  const { spoilPercent } = ruleEffects(state, defs)
  for (const key of Object.keys(state.buildings)) {
    const b = state.buildings[Number(key)]
    if (b === undefined) continue
    for (const item of removeSpoiled(b, defs, state.tick, spoilPercent)) {
      state.today.wasteSpoiled += 1
      state.today.spoiledByItem[item.type] = (state.today.spoiledByItem[item.type] ?? 0) + 1
      if (b.kind === 'pass') countShelfSpoil(state.today, item.type)
      state.events.push({ type: 'spoiled', tick: state.tick, x: b.x, y: b.y, item: item.type })
    }
  }
}

/** Empty every holder of `b` (it keeps its settings); returns the items that were in it. */
function emptyBuilding(b: Building): Item[] {
  const gone = buildingItems(b)
  switch (b.kind) {
    case 'belt':
      b.slots = [null, null]
      b.stalled = false
      break
    case 'splitter':
    case 'merger':
    case 'filter':
      b.buf = null
      break
    case 'chopper':
    case 'blender':
    case 'oven':
    case 'freezer':
    case 'boiler':
    case 'fryer':
    case 'stove':
      b.input = []
      b.output = null
      b.progress = 0
      break
    case 'assembler':
      b.inputs = {}
      b.output = null
      b.progress = 0
      break
    case 'pass':
      b.shelf = []
      break
    default:
      return gone
  }
  if (gone.length > 0 && b.status === 'blocked') b.status = 'idle'
  return gone
}

/**
 * Day end: throw away every item still held anywhere (belts, routing buffers, station and
 * assembler inputs and outputs, the pass shelf, unless the Night shelf rule keeps it). Counted as
 * spoiled waste of the ending day and as `wasteOvernight`. Pantries hold no items and keep their
 * cooldown. Mutates `state`.
 */
export function clearOvernight(state: GameState, defs: Defs): void {
  const { keepPassShelf } = ruleEffects(state, defs)
  for (const key of Object.keys(state.buildings)) {
    const b = state.buildings[Number(key)]
    if (b === undefined || (keepPassShelf && b.kind === 'pass')) continue
    for (const item of emptyBuilding(b)) {
      state.today.wasteSpoiled += 1
      state.today.wasteOvernight += 1
      state.today.spoiledByItem[item.type] = (state.today.spoiledByItem[item.type] ?? 0) + 1
      state.today.overnightByItem[item.type] = (state.today.overnightByItem[item.type] ?? 0) + 1
    }
  }
}
