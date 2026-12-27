// Welcome-back dialog (GAME_DESIGN 4, "While you are away"): what the away shifts paid, one button. It is shown
// before the day summary and end screen. Esc does not dismiss; focus starts on the heading.

import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { AWAY_SHIFT_CAP, AWAY_SHIFT_HOURS } from '../sim/constants.ts'
import { formatAway } from './awayView.ts'
import { handleModalKeys } from './modalKeys.ts'
import Money from './Money.tsx'
import type { AwayReport } from './session.ts'

function Row({ k, v }: { k: string; v: ReactNode }) {
  return (
    <div className="sum-row">
      <dt>{k}</dt>
      <dd className="num">{v}</dd>
    </div>
  )
}

export default function WelcomeBack({ report, onDismiss }: { report: AwayReport; onDismiss: () => void }) {
  const dialogRef = useRef<HTMLDivElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true })
  }, [])

  return (
    <div className="modal-backdrop">
      <div
        ref={dialogRef}
        className="modal summary-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="away-title"
        onKeyDown={(e) => handleModalKeys(e, dialogRef.current)}
      >
        <h2 id="away-title" ref={headingRef} className="sum-title" tabIndex={-1}>
          Welcome back
        </h2>
        <dl className="sum-kv">
          <Row k="Time away" v={formatAway(report.ms)} />
          <Row k="Paid time" v={`${report.shifts * AWAY_SHIFT_HOURS} h of ${AWAY_SHIFT_CAP * AWAY_SHIFT_HOURS} h max`} />
          <Row k="Restaurant" v={<Money cents={report.flagship} />} />
          {report.hasBranches && <Row k="Branches" v={<Money cents={report.branches} />} />}
          <div className="sum-row total">
            <dt>Total</dt>
            <dd className="num money">
              +<Money cents={report.total} />
            </dd>
          </div>
        </dl>
        <div className="sum-footer">
          <button type="button" className="btn-primary sum-button" onClick={onDismiss}>
            Back to kitchen
          </button>
        </div>
      </div>
    </div>
  )
}
