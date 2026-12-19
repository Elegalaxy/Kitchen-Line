// The opening warning checks configured production, not production rate or today's buffers.
import { describe, expect, it } from 'vitest'
import { DEFS } from '../content/index.ts'
import { LAYOUTS, LAYOUT_SETUP } from '../content/layouts.ts'
import { applyCommand } from '../sim/commands.ts'
import { createGame } from '../sim/game.ts'
import { applyLayout } from '../sim/layout.ts'
import type { Command, GameState } from '../sim/types.ts'
import { serviceIssues } from './serviceReadiness.ts'

const fresh = () => createGame(DEFS, 'pre-service')
function must(state: GameState, cmd: Command): GameState {
  const out = applyCommand(state, DEFS, cmd)
  expect(out.result.ok).toBe(true)
  return out.state
}
function layout(name: string): GameState {
  const out = applyLayout(fresh(), DEFS, LAYOUTS[name] ?? [], LAYOUT_SETUP[name])
  expect(out.rejected, name).toEqual([])
  return out.state
}

describe('pre-service production routes', () => {
  it('flags the empty starter kitchen and only the unbuilt dish after adding Salad', () => {
    expect(serviceIssues(fresh(), DEFS)).toEqual([
      { dish: 'fries', name: 'Fries', hint: expect.stringMatching(/Chopper.*Fryer/) },
    ])
    const fries = layout('friesLine')
    const menu = must(fries, { type: 'setMenu', dishes: ['fries', 'salad'] })
    expect(serviceIssues(menu, DEFS)).toEqual([
      { dish: 'salad', name: 'Salad', hint: expect.stringMatching(/Assembler/) },
    ])
  })

  it('finds the configured routes on all the working named layouts', () => {
    for (const name of Object.keys(LAYOUT_SETUP).concat('friesLine')) {
      const state = layout(name)
      const before = structuredClone(state)
      expect(serviceIssues(state, DEFS), name).toEqual([])
      expect(state, name).toEqual(before)
    }
  })

  it('rejects reversed belts and finished dishes with no exit to the pass', () => {
    let state = layout('friesLine')
    state = must(state, { type: 'rotate', x: 5, y: 2 })
    state = must(state, { type: 'rotate', x: 5, y: 2 })
    expect(serviceIssues(state, DEFS)[0]?.hint).toBe('Connect the station output to a pass.')
    expect(serviceIssues(layout('demoBeltLine'), DEFS).map(({ dish }) => dish)).toEqual(['fries'])
  })

  it('does not get stuck tracing an ingredient around a belt loop', () => {
    let state = fresh()
    state = must(state, { type: 'place', kind: 'belt', x: 1, y: 2, dir: 1 })
    state = must(state, { type: 'place', kind: 'belt', x: 2, y: 2, dir: 2 })
    state = must(state, { type: 'place', kind: 'belt', x: 2, y: 3, dir: 3 })
    state = must(state, { type: 'place', kind: 'belt', x: 1, y: 3, dir: 0 })
    expect(serviceIssues(state, DEFS).map(({ dish }) => dish)).toEqual(['fries'])
  })

  it('catches a paused input to the second assembler tile and ignores it once resumed', () => {
    const salad = layout('friesSaladLine')
    const paused = must(salad, { type: 'configure', x: 0, y: 1, paused: true })
    expect(serviceIssues(paused, DEFS)).toEqual([
      { dish: 'salad', name: 'Salad', hint: 'Resume the paused pantries feeding this dish.' },
    ])
    expect(serviceIssues(must(paused, { type: 'configure', x: 0, y: 1, paused: false }), DEFS)).toEqual([])
  })

  it('follows a filter, splitter and merger and checks the filter configuration', () => {
    let state = must(layout('friesLine'), { type: 'remove', x: 5, y: 2 })
    state = must(state, { type: 'place', kind: 'filter', x: 5, y: 2, dir: 1, config: { filterItem: 'fries' } })
    state = must(state, { type: 'place', kind: 'splitter', x: 5, y: 1, dir: 0 })
    state = must(state, { type: 'place', kind: 'merger', x: 6, y: 1, dir: 2 })
    expect(serviceIssues(state, DEFS)).toEqual([])
    state = must(state, { type: 'remove', x: 6, y: 2 })
    state = must(state, { type: 'place', kind: 'belt', x: 6, y: 2, dir: 0 })
    // The merger and belt now point at each other; no legal transfer reaches the pass.
    expect(serviceIssues(state, DEFS).map(({ dish }) => dish)).toEqual(['fries'])
    state = must(layout('friesLine'), { type: 'remove', x: 5, y: 2 })
    state = must(state, { type: 'place', kind: 'filter', x: 5, y: 2, dir: 1, config: { filterItem: 'fries' } })
    expect(serviceIssues(state, DEFS).map(({ dish }) => dish)).toEqual(['fries'])
    state = must(state, { type: 'configure', x: 5, y: 2, filterItem: 'potato' })
    expect(serviceIssues(state, DEFS)).toEqual([])
  })
})
