// The Menu tab's regulars (GAME_DESIGN 6.8): a count, one two-line row each and the progress toward the next one.
// Read-only, so nothing here looks like a control. Nothing at the stall. Hearts always come with a number.

import type { Defs, GameState } from '../sim/types.ts'
import { REGULAR_MAX_HEARTS } from '../sim/constants.ts'
import { regularsView } from './regularsView.ts'

export default function RegularsSection({ state, defs }: { state: GameState; defs: Defs }) {
  const view = regularsView(state, defs)
  if (view === null) return null
  return (
    <section className="regulars" aria-labelledby="regulars-title">
      <h3 id="regulars-title" className="menu-group-title">
        <span>Regulars</span>
        <span className="num menu-count">
          {view.count} / {view.max}
        </span>
      </h3>
      {view.empty !== null && <p className="menu-note">{view.empty}</p>}
      {view.cards.length > 0 && (
        <ul className="regular-list">
          {view.cards.map((c) => (
            <li key={c.id} className="regular">
              <span className="regular-name">{c.name}</span>
              <span className="regular-hearts num">
                <span aria-hidden="true">
                  {c.heartsText} {c.hearts}
                </span>
                <span className="sr-only">
                  {c.hearts} of {REGULAR_MAX_HEARTS} hearts
                </span>
              </span>
              <span className="regular-dish num">
                <span aria-hidden="true">{c.emoji} </span>
                {c.dish}, tip {c.nextTip}
              </span>
              <span className={`regular-status regular-${c.status.tone} num`}>
                {c.status.icon !== '' && <span aria-hidden="true">{c.status.icon} </span>}
                {c.status.text}
              </span>
            </li>
          ))}
        </ul>
      )}
      {view.next !== null && <p className="menu-note num">{view.next}</p>}
    </section>
  )
}
