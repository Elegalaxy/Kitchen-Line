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

/** Placement tools have a facing. Sell, pantry-pause, copy and paste modes do not. */
export function isPlacementTool(tool: Tool): tool is BuildingKind {
  return tool !== null && tool !== 'remove' && tool !== 'pause' && tool !== 'copy' && tool !== 'paste'
}

/** Tools that are used by dragging on the grid, so touch panning is off for them. */
export function isDragTool(tool: Tool): boolean {
  return tool === 'belt' || tool === 'copy'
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
  if (ui.tool === 'copy') {
    return {
      lead: 'Copy mode: drag a rectangle over the buildings to copy. The pass and items are not copied.',
      keys: ' Keyboard: focus the grid, Enter marks each corner. Esc to cancel.',
      touch: ' Cancel leaves copy mode.',
    }
  }
  if (ui.tool === 'paste') {
    return {
      lead: 'Paste mode: the outline shows the cost and any blocked tiles.',
      keys: ' Click or press Enter to paste, Esc to cancel.',
      touch: ' Tap to preview, tap the same tile again (or Paste here) to paste.',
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
