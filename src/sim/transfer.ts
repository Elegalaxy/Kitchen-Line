// Item hand-over between buildings (plan Step 3).
// `tryInsert(state, building, item, fromDir)` puts `item` into `building` if it accepts
// it and returns true; otherwise it changes nothing and returns false. `fromDir` is the
// direction from the receiving building towards the sender. Rules so far:
//   belt: accepts into slot 0 from its back, left or right, only if slot 0 is empty.
//         Never from its front. Offline (warming) buildings accept nothing.
//   chopper/fryer/stove: accept an item only if a station recipe exists for it (this
//         station, this input), the input holds fewer than STATION_INPUT_CAP items, and
//         it does not come from the station's front (back, left and right are fine).
//   assembler: accepts an item only if it is an input of the selected recipe (none set =
//         nothing accepted), that input holds fewer than ASSEMBLER_INPUT_CAP items, and it
//         does not come from the front of the building (back, left and right are fine;
//         the front is the direction `dir`, which for the second tile is also refused).
//   pass: accepts dishes only (by the item's def kind), from any side. The shelf keeps at most
//         PASS_SHELF_CAP of each dish. When it already holds that many, a new copy is REFUSED
//         (the belt backs up, so the pantries stop buying) unless it would block another dish or
//         the oldest copy is already PASS_DROP_AGE_TICKS old (stretched like the shelf life by the
//         Cold room house rule, rules.ts). "Blocks another dish" means the
//         sender is a belt and the item right behind it on that belt is a different item. Then
//         the oldest copy of the full dish is thrown away (counted as spoiled waste:
//         `wasteSpoiled`, `spoiledByItem` and a `spoiled` event) and the new dish takes its place.
//         So a one-dish line backs up and stops buying, while an unsold dish never jams a
//         mixed belt. The new dish counts in `delivered`;
//         customers.ts matches shelf dishes to waiting customers each tick (a sale).
//   bin:  accepts any item from any side and counts it as binned waste.
//   splitter/merger/filter: one-item buffer, see logistics.ts (`acceptRouting`).
// Every other kind refuses for now (their steps add acceptance).

import { buildingAt, neighbor } from './grid.ts'
import { acceptRouting } from './logistics.ts'
import { ASSEMBLER_INPUT_CAP, PASS_SHELF_CAP, STATION_INPUT_CAP } from './constants.ts'
import { passDropAge } from './rules.ts'
import { countShelfSpoil } from './spoil.ts'
import type { Building, Defs, Dir, GameState, Item, ItemId, StationRecipe } from './types.ts'

export function opposite(dir: Dir): Dir {
  return ((dir + 2) % 4) as Dir
}

/** The recipe a `station` uses for `input`, if any. */
export function findStationRecipe(defs: Defs, station: StationRecipe['station'], input: ItemId): StationRecipe | undefined {
  return defs.stationRecipes.find((r) => r.station === station && r.input === input)
}

export function tryInsert(state: GameState, defs: Defs, building: Building, item: Item, fromDir: Dir): boolean {
  if (building.onlineAt > state.tick) return false
  switch (building.kind) {
    case 'belt': {
      if (fromDir === building.dir) return false
      if (building.slots[0] !== null) return false
      building.slots[0] = item
      return true
    }
    case 'chopper':
    case 'blender':
    case 'oven':
    case 'freezer':
    case 'boiler':
    case 'fryer':
    case 'stove': {
      if (fromDir === building.dir) return false
      if (building.input.length >= STATION_INPUT_CAP) return false
      if (findStationRecipe(defs, building.kind, item.type) === undefined) return false
      building.input.push(item)
      return true
    }
    case 'assembler': {
      if (fromDir === building.dir || building.recipe === null) return false
      const inputs = defs.dishes[building.recipe]?.inputs
      if (inputs === undefined || !inputs.includes(item.type)) return false
      const held = building.inputs[item.type] ?? []
      if (held.length >= ASSEMBLER_INPUT_CAP) return false
      building.inputs[item.type] = [...held, item]
      return true
    }
    case 'splitter':
    case 'merger':
    case 'filter':
      return acceptRouting(state, building, item, fromDir)
    case 'pass': {
      if (defs.items[item.type]?.kind !== 'dish') return false
      const same = building.shelf.filter((d) => d.type === item.type)
      if (same.length >= PASS_SHELF_CAP) {
        // Shelf full of this dish: refuse (back-pressure) unless it blocks another dish or the oldest is old (GAME_DESIGN 5.3).
        const oldest = same[0]
        // A different dish waiting right behind this one on the feeding belt would be stuck: drop now.
        const at = neighbor(building.x, building.y, fromDir)
        const sender = buildingAt(state, at.x, at.y)
        const feeder = sender === null ? undefined : state.buildings[sender]
        const behind = feeder !== undefined && feeder.kind === 'belt' ? feeder.slots[0] : null
        const blocksOther = behind !== null && behind.type !== item.type
        if (!blocksOther && oldest !== undefined && state.tick - oldest.bornTick < passDropAge(state, defs)) return false
        if (oldest !== undefined) {
          building.shelf.splice(building.shelf.indexOf(oldest), 1)
          state.today.wasteSpoiled += 1
          state.today.spoiledByItem[oldest.type] = (state.today.spoiledByItem[oldest.type] ?? 0) + 1
          countShelfSpoil(state.today, oldest.type)
          state.events.push({ type: 'spoiled', tick: state.tick, x: building.x, y: building.y, item: oldest.type })
        }
      }
      building.shelf.push(item)
      building.delivered += 1
      building.status = 'ok'
      state.events.push({ type: 'delivered', tick: state.tick, x: building.x, y: building.y, item: item.type })
      return true
    }
    case 'bin': {
      state.today.wasteBinned += 1
      building.status = 'ok'
      state.events.push({ type: 'binned', tick: state.tick, x: building.x, y: building.y, item: item.type })
      return true
    }
    default:
      return false
  }
}
