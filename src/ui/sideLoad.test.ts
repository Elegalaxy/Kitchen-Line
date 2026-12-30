// Tests for the joined-lines hint: it names the belt where a spoiled item's line meets another.

import { describe, expect, it } from 'vitest'
import { DEFS } from '../content/index.ts'
import { applyCommand } from '../sim/commands.ts'
import { createGame } from '../sim/game.ts'
import type { Command, GameState } from '../sim/types.ts'
import { dayTakeaway } from './daySummaryView.ts'
import { findSpoilJunction, junctionText, markedJunction } from './sideLoad.ts'

function build(cmds: Command[]): GameState {
  let s = createGame(DEFS, 'join')
  s = { ...s, money: 100_000 }
  for (const c of cmds) {
    const r = applyCommand(s, DEFS, c)
    expect(r.state).not.toBe(s)
    s = r.state
  }
  return s
}

const belt = (x: number, y: number, dir: 0 | 1 | 2 | 3): Command => ({ type: 'place', kind: 'belt', x, y, dir })

/** A tomato line going east along y=2, and a lettuce line coming up into it at (3, 2). */
const joined: Command[] = [
  { type: 'place', kind: 'pantry', x: 1, y: 2, dir: 1 },
  { type: 'configure', x: 1, y: 2, ingredient: 'tomato' },
  belt(2, 2, 1),
  belt(3, 2, 1),
  { type: 'place', kind: 'fryer', x: 4, y: 2, dir: 1 },
  { type: 'place', kind: 'pantry', x: 3, y: 4, dir: 0 },
  { type: 'configure', x: 3, y: 4, ingredient: 'lettuce' },
  { type: 'place', kind: 'chopper', x: 3, y: 3, dir: 0 },
]

const spoiled = (byItem: Record<string, number>, overnight: Record<string, number> = {}) => ({
  spoiledByItem: byItem,
  overnightByItem: overnight,
})

describe('findSpoilJunction', () => {
  it('names the belt where the spoiled item joins, following it through a station', () => {
    const s = build(joined)
    const j = findSpoilJunction(s, DEFS, spoiled({ choppedLettuce: 5 }))
    expect(j).toEqual({ item: 'choppedLettuce', x: 3, y: 2 })
    expect(junctionText(DEFS, j!)).toContain('belt at 3, 2')
  })

  it('says nothing for a few spoiled items or for food left at close', () => {
    const s = build(joined)
    expect(findSpoilJunction(s, DEFS, spoiled({ choppedLettuce: 2 }))).toBeNull()
    expect(findSpoilJunction(s, DEFS, spoiled({ choppedLettuce: 9 }, { choppedLettuce: 9 }))).toBeNull()
  })

  it('leaves out dishes that spoiled on the pass shelf', () => {
    const s = build(joined)
    const day = spoiled({ choppedLettuce: 9 })
    expect(findSpoilJunction(s, DEFS, { ...day, shelfByItem: { choppedLettuce: 7 } })).toBeNull()
    expect(findSpoilJunction(s, DEFS, { ...day, shelfByItem: { choppedLettuce: 6 } })).not.toBeNull()
  })

  it('says nothing for a line with no junction, such as a plain corner', () => {
    const s = build([
      { type: 'place', kind: 'pantry', x: 1, y: 2, dir: 1 },
      { type: 'configure', x: 1, y: 2, ingredient: 'tomato' },
      belt(2, 2, 0),
      belt(2, 1, 1),
    ])
    expect(findSpoilJunction(s, DEFS, spoiled({ tomato: 9 }))).toBeNull()
  })

  it('says nothing when the joined belt leads nowhere', () => {
    const s = build([...joined, { type: 'remove', x: 4, y: 2 }])
    expect(findSpoilJunction(s, DEFS, spoiled({ choppedLettuce: 5 }))).toBeNull()
  })

  it('says nothing once a merger replaces the belt', () => {
    const s = build([...joined, { type: 'remove', x: 3, y: 2 }, { type: 'place', kind: 'merger', x: 3, y: 2, dir: 1 }])
    expect(findSpoilJunction(s, DEFS, spoiled({ choppedLettuce: 5 }))).toBeNull()
  })

  it('marks the belt between services only', () => {
    const s = build(joined)
    const lastDay = spoiled({ choppedLettuce: 5 }) as GameState['lastDay']
    expect(markedJunction({ ...s, lastDay }, DEFS)).toMatchObject({ x: 3, y: 2 })
    expect(markedJunction({ ...s, lastDay, phase: 'service' }, DEFS)).toBeNull()
    expect(markedJunction({ ...s, lastDay: null }, DEFS)).toBeNull()
  })

  it('becomes the day takeaway when waste is the biggest problem', () => {
    const s = build(joined)
    const day = { lostFull: 0 } as Parameters<typeof dayTakeaway>[0]
    const hint = { kind: 'waste', item: 'choppedLettuce', count: 5 } as Parameters<typeof dayTakeaway>[1]
    const t = dayTakeaway(day, hint, s, DEFS, { item: 'choppedLettuce', x: 3, y: 2 })
    expect(t.kind).toBe('waste')
    expect(t.text).toContain('Merger')
  })
})
