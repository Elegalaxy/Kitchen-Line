// Tests for copy and paste: what is copied (settings, not items, never the pass), the preview
// (price, blocked tiles, tier and money), all-or-nothing paste as one undo entry, and the
// keyboard and drag actions.

import { describe, expect, it } from 'vitest'
import { DEFS } from '../content/index.ts'
import { createGame } from '../sim/game.ts'
import type { Command } from '../sim/types.ts'
import { confirmAction, handleHotkey, pasteAt, rotateAction, selectTool } from './actions.ts'
import type { Ctx } from './actions.ts'
import { computeOverlay } from './canvas/input.ts'
import { captureRect, pasteCommands, planPaste } from './clipboard.ts'
import { createStore } from './store.ts'
import { createUiStore } from './uiState.ts'

const noTimers = { now: () => 0, setTimer: () => undefined }

function setup(): Ctx {
  const store = createStore(DEFS, createGame(DEFS, 'clip-test'), noTimers)
  return { store, ui: createUiStore({ setTimer: () => undefined }) }
}

function place(ctx: Ctx, cmd: Command): void {
  expect(ctx.store.dispatch(cmd)).toEqual({ ok: true })
}

/** A belt and a filter and a paused pantry in the top-left corner. */
function block(ctx: Ctx): void {
  place(ctx, { type: 'place', kind: 'belt', x: 1, y: 0, dir: 2 })
  place(ctx, { type: 'place', kind: 'filter', x: 2, y: 0, dir: 1, config: { filterItem: 'potato' } })
  place(ctx, { type: 'place', kind: 'pantry', x: 1, y: 1, dir: 0, config: { ingredient: 'tomato', interval: 40, paused: true } })
}

const RECT = { from: { x: 2, y: 1 }, to: { x: 1, y: 0 } }

describe('captureRect', () => {
  it('copies settings relative to the top-left, in either drag direction', () => {
    const ctx = setup()
    block(ctx)
    const clip = captureRect(ctx.store.getState(), RECT)
    expect(clip?.pieces).toEqual([
      { kind: 'belt', dx: 0, dy: 0, dir: 2 },
      { kind: 'filter', dx: 1, dy: 0, dir: 1, config: { filterItem: 'potato' } },
      { kind: 'pantry', dx: 0, dy: 1, dir: 0, config: { ingredient: 'tomato', interval: 40, paused: true } },
    ])
  })

  it('never copies the pass, and copies an assembler only when both tiles are inside', () => {
    const ctx = setup()
    expect(captureRect(ctx.store.getState(), { from: { x: 7, y: 2 }, to: { x: 7, y: 2 } })).toBeNull()
    place(ctx, { type: 'place', kind: 'assembler', x: 3, y: 4, dir: 0 })
    expect(captureRect(ctx.store.getState(), { from: { x: 3, y: 4 }, to: { x: 3, y: 4 } })).toBeNull()
    expect(captureRect(ctx.store.getState(), { from: { x: 3, y: 4 }, to: { x: 4, y: 4 } })?.pieces).toHaveLength(1)
  })

  it('copies the settings but not the items', () => {
    const ctx = setup()
    block(ctx)
    const state = structuredClone(ctx.store.getState())
    const belt = Object.values(state.buildings).find((b) => b.kind === 'belt')
    if (belt?.kind === 'belt') belt.slots = [{ item: 'potato', age: 0 } as never, null]
    const clip = captureRect(state, RECT)
    expect(JSON.stringify(clip)).not.toContain('slots')
  })
})

describe('planPaste', () => {
  it('prices the block and names blocked and off-grid tiles', () => {
    const ctx = setup()
    block(ctx)
    const state = ctx.store.getState()
    const clip = captureRect(state, RECT)!
    const free = planPaste(state, DEFS, clip, { x: 3, y: 4 })
    expect(free.reason).toBeNull()
    expect(free.cost).toBe(DEFS.buildings.belt.cost + DEFS.buildings.filter.cost + DEFS.buildings.pantry.cost)
    const over = planPaste(state, DEFS, clip, { x: 2, y: 0 })
    expect(over.reason).toBe('occupied')
    expect(over.pieces.filter((p) => p.reason !== null).length).toBeGreaterThan(0)
    expect(planPaste(state, DEFS, clip, { x: 7, y: 5 }).reason).toBe('out of bounds')
  })

  it('refuses a locked building and too little money', () => {
    const ctx = setup()
    const state = ctx.store.getState()
    const clip = { pieces: [{ kind: 'oven' as const, dx: 0, dy: 0, dir: 0 as const }] }
    expect(planPaste(state, DEFS, clip, { x: 3, y: 4 }).reason).toBe('locked by tier')
    const belts = { pieces: [{ kind: 'belt' as const, dx: 0, dy: 0, dir: 0 as const }] }
    expect(planPaste({ ...state, money: 0 }, DEFS, belts, { x: 3, y: 4 }).reason).toBe('cannot afford')
    expect(pasteCommands(belts, { x: 3, y: 4 })).toEqual([{ type: 'place', kind: 'belt', x: 3, y: 4, dir: 0 }])
  })
})

describe('paste actions', () => {
  it('charges full price and undoes as one entry', () => {
    const ctx = setup()
    block(ctx)
    ctx.ui.set({ clip: captureRect(ctx.store.getState(), RECT) })
    const before = ctx.store.getState()
    const undoBefore = ctx.store.getSnapshot().undo.count
    expect(pasteAt(ctx, { x: 3, y: 4 })).toBe(true)
    const cost = DEFS.buildings.belt.cost + DEFS.buildings.filter.cost + DEFS.buildings.pantry.cost
    expect(ctx.store.getState().money).toBe(before.money - cost)
    expect(ctx.store.getSnapshot().undo).toEqual({ count: undoBefore + 1, label: 'Paste ×3' })
    expect(ctx.store.undo().ok).toBe(true)
    expect(ctx.store.getState().money).toBe(before.money)
    expect(ctx.store.getState().tiles).toEqual(before.tiles)
  })

  it('places nothing when one tile is blocked', () => {
    const ctx = setup()
    block(ctx)
    ctx.ui.set({ clip: captureRect(ctx.store.getState(), RECT) })
    place(ctx, { type: 'place', kind: 'bin', x: 3, y: 5, dir: 0 })
    const before = ctx.store.getState()
    expect(pasteAt(ctx, { x: 3, y: 4 })).toBe(false)
    expect(ctx.store.getState()).toBe(before)
    expect(ctx.ui.get().toast?.text).toContain('Cannot paste')
  })

  it('works from the keyboard: C, two corners, then Enter pastes', () => {
    const ctx = setup()
    block(ctx)
    handleHotkey(ctx, { type: 'copy' }, true)
    ctx.ui.setCursor({ x: 1, y: 0 }, true)
    confirmAction(ctx)
    expect(ctx.ui.get().drag).toEqual({ from: { x: 1, y: 0 } })
    ctx.ui.setCursor({ x: 2, y: 1 }, true)
    confirmAction(ctx)
    expect(ctx.ui.get().tool).toBe('paste')
    ctx.ui.setCursor({ x: 3, y: 4 }, true)
    expect(computeOverlay(ctx.store.getState(), DEFS, ctx.ui.get()).label?.text).toMatch(/Paste 3/)
    confirmAction(ctx)
    expect(Object.keys(ctx.store.getState().buildings)).toHaveLength(8)
  })

  it('will not enter paste mode without a copy, and does not rotate a block', () => {
    const ctx = setup()
    selectTool(ctx, 'paste')
    expect(ctx.ui.get().tool).toBeNull()
    selectTool(ctx, 'copy')
    rotateAction(ctx)
    expect(ctx.ui.get().dir).toBe(1)
    expect(ctx.ui.get().toast?.text).toContain('cannot be rotated')
  })
})
