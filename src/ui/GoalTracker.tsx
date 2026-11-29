// Pinned goal tracker (above the orders strip): the current tier's goals as compact chips with
// a count and a bar each, so progress is visible while building. A done goal shows a check
// mark and "Done" colour plus text. Read-only; the full list, the upgrade and the expansion
// live in the Goals tab. Once every goal of the tier is done it shrinks to one line.
// On phones it starts folded to its title, count and the unfinished goal nearest to done, so the
// grid sits higher; the title button shows all chips and the choice is remembered (goalsFold.ts).

import { useState } from 'react'
import { readGoalsOpen, writeGoalsOpen } from './goalsFold.ts'
import { goalRows, goalStage, nearestGoal } from './goalsView.ts'
import { getBrowserStorage } from './persistence.ts'
import type { Snapshot } from './store.ts'
import type { Defs } from '../sim/types.ts'

export default function GoalTracker({ snap, defs }: { snap: Snapshot; defs: Defs }) {
  const [open, setOpen] = useState(() => readGoalsOpen(getBrowserStorage()))
  const state = snap.state
  const stage = goalStage(state, defs)
  const rows = goalRows(state, defs, stage.tier)
  if (rows.length === 0) return null
  const left = rows.filter((r) => !r.done).length
  const title = (
    <>
      {stage.tier === 'chain' ? 'Chain goals' : 'Goals'} <span className="num goal-tracker-count">{rows.length - left} / {rows.length}</span>
    </>
  )
  // Nothing to fold once every goal is done: the panel is already one line.
  const foldable = left > 0
  const next = nearestGoal(rows)
  const toggle = () => {
    writeGoalsOpen(getBrowserStorage(), !open)
    setOpen(!open)
  }
  return (
    <section className={`panel goal-tracker${foldable ? ' foldable' : ''}${open ? ' open' : ''}`} aria-label="Goals">
      <h2 className="panel-title">
        <span className="goal-title-text">{title}</span>
        {/* Phones only (CSS); each of the two titles is hidden where the other shows. */}
        {foldable && (
          <button type="button" className="goal-toggle" aria-expanded={open} aria-controls="goal-tracker-list" onClick={toggle}>
            <span>{title}</span>
            <span className="goal-toggle-word" aria-hidden="true">
              {open ? 'Hide ▴' : 'Show ▾'}
            </span>
          </button>
        )}
      </h2>
      {/* Phones only (CSS), while folded. */}
      {next !== null && !open && (
        <p className="goal-next">
          <span className="goal-next-label">
            <span className="sr-only">Closest goal: </span>
            {next.label}
          </span>
          <span className="num goal-next-count">{next.text}</span>
          <span className="goal-bar" aria-hidden="true">
            <span className="goal-bar-fill" style={{ width: `${next.pct}%` }} />
          </span>
        </p>
      )}
      {left === 0 ? (
        <p className="goal-tracker-done">✓ All {stage.label} goals done</p>
      ) : (
        <ul id="goal-tracker-list" className="goal-tracker-list">
          {rows.map((r) => (
            <li key={r.id} className={`goal-chip${r.done ? ' done' : ''}`} title={`${r.label}: ${r.text}`}>
              <span className="goal-chip-head">
                <span aria-hidden="true">{r.done ? '✓' : '○'}</span>
                <span className="goal-chip-label">
                  {r.label}
                  <span className="sr-only">{r.done ? ' (done)' : ` (${r.text})`}</span>
                </span>
              </span>
              <span className="num goal-chip-count">{r.done ? 'Done' : r.text}</span>
              <span className="goal-bar" aria-hidden="true">
                <span className="goal-bar-fill" style={{ width: `${r.pct}%` }} />
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
