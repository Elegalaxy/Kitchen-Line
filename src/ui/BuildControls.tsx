// Rotate and Cancel beside the kitchen grid on phones and coarse pointers. They call the
// same rotateAction / cancelAction as R and Esc. Hidden on a mouse-and-keyboard desktop
// so the existing shortcuts stay the way to rotate and leave a tool. With no tool active
// and a building selected, the same slot holds a jump to the Inspector, which sits below
// the build palette.

import { cancelAction, pasteAt, rotateAction } from './actions.ts'
import type { Ctx } from './actions.ts'
import { isPlacementTool, showBuildControls } from './buildControls.ts'
import { debugLog } from './debug.ts'
import { DIR_NAME } from './format.ts'
import type { UiState } from './uiState.ts'

function focusGrid(): void {
  const grid = document.querySelector('.grid-canvas')
  if (grid instanceof HTMLElement) {
    grid.focus()
    debugLog('[ui]', 'build controls focus grid')
  }
}

function showInspector(ctx: Ctx): void {
  ctx.ui.set({ tab: 'build' })
  // The Build tab may only be mounted by this change.
  requestAnimationFrame(() => {
    const panel = document.getElementById('inspector')
    if (panel === null) return
    panel.focus({ preventScroll: true })
    panel.scrollIntoView({ block: 'start' })
    debugLog('[ui]', 'build controls jump to inspector')
  })
}

export default function BuildControls({ ctx, ui, selected = null }: { ctx: Ctx; ui: UiState; selected?: string | null }) {
  if (!showBuildControls(ui.tool)) {
    if (selected === null) return null
    return (
      <div className="build-controls">
        <button type="button" className="btn build-ctrl" onClick={() => showInspector(ctx)}>
          <span>
            {selected} details <span aria-hidden="true">↓</span>
          </span>
        </button>
      </div>
    )
  }
  const placement = isPlacementTool(ui.tool)
  return (
    <div className="build-controls" role="toolbar" aria-label="Build controls">
      {placement && (
        <button
          type="button"
          className="btn build-ctrl"
          aria-label={`Rotate, now facing ${DIR_NAME[ui.dir]}`}
          onClick={() => {
            debugLog('[ui]', 'build controls rotate', ui.tool, 'from', ui.dir)
            rotateAction(ctx)
            debugLog('[ui]', 'build controls facing', ctx.ui.get().dir)
          }}
        >
          Rotate
        </button>
      )}
      {ui.tool === 'paste' && (
        <button
          type="button"
          className="btn build-ctrl"
          disabled={ui.cursor === null}
          onClick={() => {
            const at = ctx.ui.get().cursor
            if (at !== null) pasteAt(ctx, at)
          }}
        >
          {ui.cursor === null ? 'Tap the grid first' : 'Paste here'}
        </button>
      )}
      <button
        type="button"
        className="btn build-ctrl"
        onClick={() => {
          const before = ctx.ui.get()
          debugLog('[ui]', 'build controls cancel', before.tool, before.drag !== null ? 'drag' : 'tool')
          cancelAction(ctx)
          const after = ctx.ui.get()
          debugLog('[ui]', 'build controls cancelled', after.tool, after.drag !== null ? 'drag' : 'idle')
          if (after.tool === null) {
            requestAnimationFrame(focusGrid)
          }
        }}
      >
        Cancel
      </button>
    </div>
  )
}
