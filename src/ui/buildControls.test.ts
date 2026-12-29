// Phone build-control helpers: which tools show Rotate, hint copy, and that placing still
// uses the ghost facing on a free tile and the tutorial facing on a hint tile.

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { DEFS } from '../content/index.ts'
import { createGame } from '../sim/game.ts'
import { cancelAction, placeAt, rotateAction, selectTool } from './actions.ts'
import type { Ctx } from './actions.ts'
import BuildControls from './BuildControls.tsx'
import { gridHint, isPlacementTool, showBuildControls } from './buildControls.ts'
import { createStore } from './store.ts'
import { tutorialHints } from './tutorial.ts'
import { createUiStore } from './uiState.ts'

const make = (): Ctx => ({
  store: createStore(DEFS, createGame(DEFS, 'build-controls'), { now: () => 0, setTimer: () => undefined }),
  ui: createUiStore({ setTimer: () => undefined }),
})

describe('build controls', () => {
  it('shows the bar for any active tool, and Rotate only for placement tools', () => {
    expect(showBuildControls(null)).toBe(false)
    expect(showBuildControls('belt')).toBe(true)
    expect(showBuildControls('remove')).toBe(true)
    expect(showBuildControls('pause')).toBe(true)
    expect(isPlacementTool('fryer')).toBe(true)
    expect(isPlacementTool('belt')).toBe(true)
    expect(isPlacementTool('remove')).toBe(false)
    expect(isPlacementTool('pause')).toBe(false)
    expect(isPlacementTool(null)).toBe(false)
  })

  it('desktop hints keep R and Esc; touch hints name Rotate and Cancel', () => {
    const ctx = make()
    const idle = gridHint(DEFS, ctx.ui.get(), ctx.store.getState())
    expect(idle.lead).toContain('Select mode')
    expect(idle.keys).toContain('arrow keys')
    expect(idle.lead).not.toContain('Keyboard')
    expect(idle.touch).toBe('')

    ctx.ui.set({ tool: 'remove' })
    const sell = gridHint(DEFS, ctx.ui.get(), ctx.store.getState())
    expect(sell.lead + sell.keys).toBe('Sell mode: click a building to sell it (100% refund). Esc to cancel.')
    expect(sell.touch).toContain('Cancel')
    expect(sell.touch).not.toMatch(/Esc|R rotates/)

    ctx.ui.set({ tool: 'pause' })
    const pause = gridHint(DEFS, ctx.ui.get(), ctx.store.getState())
    expect(pause.lead + pause.keys).toBe('Pause mode: click each pantry to pause or resume it. Esc to cancel.')
    expect(pause.touch).toContain('Cancel')

    ctx.ui.set({ tool: 'bin', dir: 1, fast: false })
    const bin = gridHint(DEFS, ctx.ui.get(), ctx.store.getState())
    expect(bin.lead + bin.keys).toBe('Bin, facing East: click to place. R rotates, Esc cancels.')
    expect(bin.touch).toContain('Rotate sets facing')
    expect(bin.touch).toContain('Cancel')
  })

  it('does not say Rotate changes a tutorial tile whose facing the game chooses', () => {
    const ctx = make()
    const hints = tutorialHints(ctx.store.getState())
    expect(hints.some((h) => h.kind === 'chopper' || h.kind === 'fryer')).toBe(true)
    const tool = hints[0].kind
    ctx.ui.set({ tool, dir: 0 })
    const hint = gridHint(DEFS, ctx.ui.get(), ctx.store.getState())
    expect(hint.touch).toContain('Tutorial tiles keep their facing')
    expect(hint.keys).toContain('Tutorial tiles keep their facing')
    expect(hint.touch).not.toMatch(/^ Rotate sets facing\. Cancel/)
  })

  it('markup has Rotate and Cancel for a station, and only Cancel in sell mode', () => {
    const ctx = make()
    ctx.ui.set({ tool: 'fryer', dir: 1 })
    const place = renderToStaticMarkup(createElement(BuildControls, { ctx, ui: ctx.ui.get() }))
    expect(place).toContain('>Rotate<')
    expect(place).toContain('>Cancel<')
    expect(place).toContain('now facing East')

    ctx.ui.set({ tool: 'remove' })
    const sell = renderToStaticMarkup(createElement(BuildControls, { ctx, ui: ctx.ui.get() }))
    expect(sell).not.toContain('>Rotate<')
    expect(sell).toContain('>Cancel<')

    ctx.ui.set({ tool: null })
    expect(renderToStaticMarkup(createElement(BuildControls, { ctx, ui: ctx.ui.get() }))).toBe('')
  })

  it('offers a jump to the selected building only while no tool is active', () => {
    const ctx = make()
    const idle = renderToStaticMarkup(createElement(BuildControls, { ctx, ui: ctx.ui.get(), selected: 'Fryer' }))
    expect(idle).toContain('Fryer details')

    ctx.ui.set({ tool: 'remove' })
    const sell = renderToStaticMarkup(createElement(BuildControls, { ctx, ui: ctx.ui.get(), selected: 'Fryer' }))
    expect(sell).not.toContain('details')
  })

  it('Rotate updates facing, a free tile uses it, a tutorial tile keeps the ghost facing, Cancel clears the tool', () => {
    const ctx = make()
    selectTool(ctx, 'belt')
    expect(ctx.ui.get().dir).toBe(1)
    rotateAction(ctx)
    expect(ctx.ui.get().dir).toBe(2)
    expect(placeAt(ctx, { x: 3, y: 4 })).toBe(true)
    const free = Object.values(ctx.store.getState().buildings).find((b) => b.x === 3 && b.y === 4)
    expect(free).toMatchObject({ kind: 'belt', dir: 2 })

    const ghost = tutorialHints(ctx.store.getState())[0]
    expect(ghost).toBeDefined()
    ctx.ui.set({ tool: ghost.kind, dir: 0, fast: false })
    expect(placeAt(ctx, { x: ghost.x, y: ghost.y })).toBe(true)
    const placedGhost = Object.values(ctx.store.getState().buildings).find((b) => b.x === ghost.x && b.y === ghost.y)
    expect(placedGhost?.dir).toBe(ghost.dir)

    cancelAction(ctx)
    expect(ctx.ui.get().tool).toBeNull()
  })
})
