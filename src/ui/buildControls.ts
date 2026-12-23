// Phone/coarse-pointer build controls next to the grid: when to show Rotate and Cancel,
// and the placement hint copy. Desktop keeps the keyboard sentences; touch copy names
// the on-screen buttons. Tutorial ghost tiles keep the facing the game chooses.

import type { BuildingKind, Defs, GameState } from '../sim/types.ts'
import { DIR_NAME } from './format.ts'
import { hasVariant, variantName } from './palette.ts'
import { tutorialHints } from './tutorial.ts'
import type { Tool, UiState } from './uiState.ts'

export type GridHint = {
  lead: string
  /** Keyboard instruction, including the leading space. Empty in select mode. */
  keys: string
  /** Touch instruction, including the leading space. Empty in select mode. */
  touch: string
}

/** Placement tools have a facing. Sell and pantry-pause modes do not. */
export function isPlacementTool(tool: Tool): tool is BuildingKind {
  return tool !== null && tool !== 'remove' && tool !== 'pause'
}

/** Rotate and Cancel sit by the grid while a tool is active. */
export function showBuildControls(tool: Tool): boolean {
  return tool !== null
}

function tutorialChoosesFacing(state: GameState, tool: BuildingKind): boolean {
  return tutorialHints(state).some((h) => h.kind === tool)
}

/** Hint under the grid: what the current tool does, plus keyboard or touch follow-up. */
export function gridHint(defs: Defs, ui: UiState, state: GameState): GridHint {
  if (ui.tool === 'remove') {
    return {
      lead: 'Sell mode: click a building to sell it (100% refund).',
      keys: ' Esc to cancel.',
      touch: ' Cancel leaves sell mode.',
    }
  }
  if (ui.tool === 'pause') {
    return {
      lead: 'Pause mode: click each pantry to pause or resume it.',
      keys: ' Esc to cancel.',
      touch: ' Cancel leaves pause mode.',
    }
  }
  if (ui.tool === null) {
    return {
      lead: 'Select mode: pick a building on the grid to inspect it, or choose one from the build palette.',
      keys: ' Keyboard: focus the grid, arrow keys move, Enter acts.',
      touch: '',
    }
  }
  const name = ui.fast && hasVariant(defs, ui.tool) ? variantName(defs, ui.tool) : defs.buildings[ui.tool].name
  const how = ui.tool === 'belt' ? 'drag to draw a line' : 'click to place'
  const ghostFacing = tutorialChoosesFacing(state, ui.tool)
  return {
    lead: `${name}, facing ${DIR_NAME[ui.dir]}: ${how}.`,
    keys: ghostFacing
      ? ' R rotates other tiles, Esc cancels. Tutorial tiles keep their facing.'
      : ' R rotates, Esc cancels.',
    touch: ghostFacing
      ? ' Rotate sets facing for other tiles. Tutorial tiles keep their facing. Cancel leaves this tool.'
      : ' Rotate sets facing. Cancel leaves this tool.',
  }
}
