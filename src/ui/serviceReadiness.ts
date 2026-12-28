// Pre-service check for a production route, independent of stock, timing and throughput.
// Each building can emit an item type only once in the trace, so belt loops terminate.

import { buildingAt, neighbor } from '../sim/grid.ts'
import { leftOf, rightOf } from '../sim/logistics.ts'
import { findStationRecipe, opposite } from '../sim/transfer.ts'
import type { Building, Defs, GameState, ItemId } from '../sim/types.ts'

function trace(state: GameState, defs: Defs, includePaused: boolean) {
  const queue: { from: Building; item: ItemId }[] = []
  const emitted = new Map<number, Set<ItemId>>()
  const assembledInputs = new Map<number, Set<ItemId>>()
  const produced = new Set<ItemId>()
  const delivered = new Set<ItemId>()
  const emit = (from: Building, item: ItemId): void => {
    let items = emitted.get(from.id)
    if (items === undefined) emitted.set(from.id, (items = new Set()))
    if (items.has(item)) return
    items.add(item)
    queue.push({ from, item })
  }
  for (const b of Object.values(state.buildings)) {
    if (b.kind === 'pantry' && (includePaused || !b.paused)) emit(b, b.ingredient)
  }
  for (const { from, item } of queue) {
    const dirs = from.kind === 'splitter' ? [leftOf(from.dir), rightOf(from.dir)]
      : from.kind === 'filter' && from.filterItem === item ? [leftOf(from.dir)] : [from.dir]
    for (const dir of dirs) {
      const { x, y } = neighbor(from.x, from.y, dir)
      const id = buildingAt(state, x, y)
      const to = id === null ? undefined : state.buildings[id]
      if (to === undefined) continue
      const side = opposite(dir)
      switch (to.kind) {
        case 'splitter':
        case 'filter':
          if (side === opposite(to.dir)) emit(to, item)
          break
        case 'belt':
        case 'merger':
          if (side !== to.dir) emit(to, item)
          break
        case 'chopper':
        case 'blender':
        case 'fryer':
        case 'stove':
        case 'oven':
        case 'freezer':
        case 'boiler': {
          if (side === to.dir) break
          const output = findStationRecipe(defs, to.kind, item)?.output
          if (output === undefined) break
          produced.add(output)
          emit(to, output)
          break
        }
        case 'assembler': {
          if (side === to.dir || to.recipe === null) break
          const needs = defs.dishes[to.recipe]?.inputs
          if (needs === undefined || !needs.includes(item)) break
          let items = assembledInputs.get(to.id)
          if (items === undefined) assembledInputs.set(to.id, (items = new Set()))
          items.add(item)
          if (needs.every((input) => items.has(input))) {
            produced.add(to.recipe)
            emit(to, to.recipe)
          }
          break
        }
        case 'pass':
          if (defs.items[item]?.kind === 'dish') delivered.add(item)
          break
      }
    }
  }
  return { produced, delivered }
}

export type ServiceIssue = { dish: ItemId; name: string; hint: string }

export function serviceIssues(state: GameState, defs: Defs): ServiceIssue[] {
  const { produced, delivered } = trace(state, defs, false)
  const missing = state.menu.filter(({ dish }) => !delivered.has(dish))
  if (missing.length === 0) return []
  const withPaused = Object.values(state.buildings).some((b) => b.kind === 'pantry' && b.paused)
    ? trace(state, defs, true).delivered : null
  const itemName = (id: ItemId): string => defs.items[id]?.name ?? id

  return missing.map(({ dish }) => {
    const def = defs.dishes[dish]
    const recipe = defs.stationRecipes.find((r) => r.output === dish)
    const prep = defs.stationRecipes.find((r) => r.output === recipe?.input)
    const hint = withPaused?.has(dish) ? 'Resume the paused pantries feeding this dish.'
      : produced.has(dish) ? 'Connect the station output to a pass.'
      : def?.inputs !== undefined ? `Feed ${def.inputs.map(itemName).join(' + ')} into an Assembler set to this dish.`
      : recipe !== undefined ? `Feed ${itemName(recipe.input)}${prep === undefined ? '' : ` from the ${defs.buildings[prep.station].name}`} into the ${defs.buildings[recipe.station].name}.`
      : 'Check the recipe and connect its production line to a pass.'
    return { dish, name: def?.name ?? dish, hint }
  })
}
