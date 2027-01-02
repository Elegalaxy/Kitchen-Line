// Confirm dialog for ranking up a prestige tier (GAME_DESIGN 8.2, Prestige tiers). Ranking up is permanent (there is
// no step down), so it follows CloseBranchConfirm: an alertdialog, Cancel has focus, Esc cancels, Tab stays inside, and
// the confirm button names what it does. Confirming only marks the rank-up in the Franchise modal; the points are spent
// when the player sells the chain.

import { useEffect, useRef } from 'react'
import type { KeyboardEvent } from 'react'

export default function PrestigeConfirm({
  tierText,
  costText,
  unlocks,
  challengeText,
  bonusText,
  patienceText,
  onCancel,
  onConfirm,
}: {
  tierText: string
  costText: string
  unlocks: string[]
  challengeText: string
  bonusText: string
  /** The next tier's change to ordinary customers' patience ("▼ -20%"), or null. */
  patienceText: string | null
  onCancel: () => void
  onConfirm: () => void
}) {
  const dialogRef = useRef<HTMLDivElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    cancelRef.current?.focus()
  }, [])
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>): void => {
    e.stopPropagation()
    if (e.key === 'Escape') {
      e.preventDefault()
      onCancel()
      return
    }
    if (e.key !== 'Tab') return
    const nodes = dialogRef.current?.querySelectorAll<HTMLElement>('button')
    if (nodes === undefined || nodes.length === 0) return
    const first = nodes[0]
    const last = nodes[nodes.length - 1]
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault()
      first.focus()
    }
  }
  return (
    <div className="modal-backdrop">
      <div
        ref={dialogRef}
        className="modal confirm-modal"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="prestige-title"
        aria-describedby="prestige-text"
        onKeyDown={onKeyDown}
      >
        <h2 id="prestige-title" className="sum-title">
          <span aria-hidden="true">⚠</span> Rank up to {tierText}?
        </h2>
        <dl className="kv">
          <div className="kv-row">
            <dt>Cost (FP)</dt>
            <dd className="num">{costText}</dd>
          </div>
          <div className="kv-row">
            <dt>Unlocks</dt>
            <dd>{unlocks.length === 0 ? '–' : unlocks.join(', ')}</dd>
          </div>
          <div className="kv-row">
            <dt>Challenge</dt>
            <dd className="num">{challengeText}</dd>
          </div>
          {patienceText !== null && (
            <div className="kv-row">
              <dt>Customer patience</dt>
              <dd className="num stat-bad">{patienceText}</dd>
            </div>
          )}
          <div className="kv-row">
            <dt>Bonus</dt>
            <dd className="num">{bonusText}</dd>
          </div>
        </dl>
        <p id="prestige-text" className="notice-help">
          Every later run is played at this tier: there is no step down. The points are spent when you sell the chain.
        </p>
        <div className="confirm-actions">
          <button ref={cancelRef} type="button" className="btn-primary" onClick={onCancel}>
            Cancel
          </button>
          <button type="button" className="btn-danger" onClick={onConfirm}>
            Rank up
          </button>
        </div>
      </div>
    </div>
  )
}
